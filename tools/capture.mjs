#!/usr/bin/env node
// Web capture for the source store (tools/reel/sources.py). Not a user command:
//   node tools/capture.mjs snapshot <url> <outDir>
// Options come as JSON on stdin ({allowHosts: ["host:port"], timeoutMs}); only the tests pass allowHosts.
// Writes original.mhtml, text.txt, preview.jpg, meta.json into outDir and exits 0,
// or prints {"error": "<code>"} and exits 1 (blocked | timeout | too_large | unreachable | bad_url).
import dns from 'node:dns/promises';
import fs from 'node:fs/promises';
import http from 'node:http';
import net from 'node:net';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {chromium} from '../node_modules/playwright/index.mjs';

const DOC_CAP = 5 * 1024 * 1024;
const TEXT_CAP = 400_000;

// net.BlockList is not used: it maps IPv4 onto its IPv6 rules and refused every public IPv4 address.
const V4 = [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16],
  ['172.16.0.0', 12], ['192.168.0.0', 16], ['224.0.0.0', 4], ['240.0.0.0', 4]];
// ::ffff:0:0/96 in hex form is refused whole; the dotted form is checked as IPv4 below.
const V6 = [['::', 128], ['::1', 128], ['::ffff:0:0', 96], ['fc00::', 7], ['fe80::', 10], ['ff00::', 8]];

const v4bits = ip => ip.split('.').reduce((n, part) => (n << 8n) | BigInt(Number(part)), 0n);
function v6bits(ip) {
  const [head, tail = null] = ip.split('::');
  const parts = s => (s ? s.split(':') : []);
  const h = parts(head), t = tail === null ? [] : parts(tail);
  const groups = tail === null ? h : [...h, ...Array(8 - h.length - t.length).fill('0'), ...t];
  return groups.reduce((n, g) => (n << 16n) | BigInt(parseInt(g, 16)), 0n);
}
const inSubnet = (bits, base, prefix, width) => (bits >> BigInt(width - prefix)) === (base >> BigInt(width - prefix));

export function isBlockedAddress(ip) {
  ip = ip.replace(/%.*$/, '');
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(ip);
  if (mapped) ip = mapped[1];
  const family = net.isIP(ip);
  if (family === 4) return V4.some(([a, p]) => inSubnet(v4bits(ip), v4bits(a), p, 32));
  if (family === 6 && !ip.includes('.')) return V6.some(([a, p]) => inSubnet(v6bits(ip), v6bits(a), p, 128));
  return true;
}

class CaptureError extends Error {
  constructor(code) { super(code); this.code = code; }
}

// Forward proxy for Chromium: resolves each host itself, refuses private addresses and connects to the
// address it checked, so redirects and DNS rebinding cannot reach this machine or the local network.
export async function startProxy(allowHosts = []) {
  const allow = new Set(allowHosts);
  const refusals = [];
  const sockets = new Set();

  async function resolveChecked(host, port) {
    const h = host.replace(/^\[|\]$/g, '');
    if (allow.has(`${h}:${port}`)) return h;
    let addrs;
    if (net.isIP(h)) addrs = [{address: h}];
    else {
      try { addrs = await dns.lookup(h, {all: true, verbatim: true}); } catch { throw new CaptureError('unreachable'); }
    }
    if (!addrs.length || addrs.some(a => isBlockedAddress(a.address))) throw new CaptureError('blocked');
    return addrs[0].address;
  }

  const server = http.createServer(async (req, res) => {
    let u;
    try { u = new URL(req.url); } catch { u = null; }
    if (!u || u.protocol !== 'http:') { res.writeHead(400).end(); return; }
    const port = Number(u.port || 80);
    let address;
    try { address = await resolveChecked(u.hostname, port); } catch (e) {
      refusals.push(e.code);
      req.socket.destroy();
      return;
    }
    const headers = {...req.headers};
    for (const h of ['proxy-connection', 'proxy-authorization', 'connection', 'keep-alive']) delete headers[h];
    const up = http.request({host: address, port, method: req.method, path: u.pathname + u.search, headers, setHost: false},
      r => { res.writeHead(r.statusCode, r.statusMessage, r.headers); r.pipe(res); });
    up.on('error', () => { refusals.push('unreachable'); req.socket.destroy(); });
    req.pipe(up);
  });

  server.on('connection', s => { sockets.add(s); s.on('close', () => sockets.delete(s)); });
  server.on('connect', async (req, sock, head) => {
    sock.on('error', () => {});
    const m = /^(\[[^\]]+\]|[^:]+):(\d+)$/.exec(req.url || '');
    if (!m) { sock.end('HTTP/1.1 400 Bad Request\r\n\r\n'); return; }
    const port = Number(m[2]);
    let address;
    try { address = await resolveChecked(m[1], port); } catch (e) {
      refusals.push(e.code);
      sock.end('HTTP/1.1 403 Forbidden\r\n\r\n');
      return;
    }
    const up = net.connect(port, address, () => {
      sock.write('HTTP/1.1 200 Connection Established\r\n\r\n');
      if (head?.length) up.write(head);
      up.pipe(sock);
      sock.pipe(up);
    });
    sockets.add(up);
    up.on('close', () => { sockets.delete(up); sock.destroy(); });
    up.on('error', () => { refusals.push('unreachable'); sock.destroy(); });
    sock.on('close', () => up.destroy());
  });

  await new Promise(r => server.listen(0, '127.0.0.1', r));
  return {
    server: `http://127.0.0.1:${server.address().port}`,
    refusals,
    close() { for (const s of sockets) s.destroy(); server.close(); },
  };
}

export async function snapshot(url, outDir, {allowHosts = [], timeoutMs = 30_000} = {}) {
  let u;
  try { u = new URL(url); } catch { throw new CaptureError('bad_url'); }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') throw new CaptureError('bad_url');

  const proxy = await startProxy(allowHosts);
  // WebRTC UDP does not go through the proxy, so it is turned off.
  const browser = await chromium.launch({proxy: {server: proxy.server, bypass: '<-loopback>'},
    args: ['--force-webrtc-ip-handling-policy=disable_non_proxied_udp']});
  try {
    const context = await browser.newContext({serviceWorkers: 'block', acceptDownloads: false, viewport: {width: 1280, height: 800}});
    const page = await context.newPage();
    const cdp = await context.newCDPSession(page);
    const {frameTree} = await cdp.send('Page.getFrameTree');
    const mainFrame = frameTree.frame.id;
    let docId = null, docBytes = 0, tooLarge = false;
    const overCap = () => { if (!tooLarge) { tooLarge = true; page.close().catch(() => {}); } };
    // The proxy cannot see document bytes inside an HTTPS tunnel, so the cap is counted here.
    cdp.on('Network.requestWillBeSent', e => {
      if (e.type === 'Document' && e.frameId === mainFrame) { docId = e.requestId; docBytes = 0; }
    });
    cdp.on('Network.responseReceived', e => {
      if (e.requestId !== docId) return;
      const len = Number(Object.entries(e.response.headers || {}).find(([k]) => k.toLowerCase() === 'content-length')?.[1]);
      if (len > DOC_CAP) overCap();
    });
    cdp.on('Network.dataReceived', e => {
      if (e.requestId !== docId) return;
      docBytes += Math.max(e.dataLength || 0, e.encodedDataLength || 0);
      if (docBytes > DOC_CAP) overCap();
    });
    await cdp.send('Network.enable');

    let domReady = false;
    page.once('domcontentloaded', () => { domReady = true; });
    let response = null;
    try {
      response = await page.goto(u.href, {waitUntil: 'load', timeout: timeoutMs});
    } catch (e) {
      if (tooLarge) throw new CaptureError('too_large');
      if (proxy.refusals.includes('blocked')) throw new CaptureError('blocked');
      if (e.name !== 'TimeoutError') throw new CaptureError('unreachable');
      if (!domReady) throw new CaptureError('timeout');
    }
    if (tooLarge) throw new CaptureError('too_large');
    if (response && response.status() >= 400) throw new CaptureError('unreachable');
    const finalUrl = page.url();
    if (!/^https?:/.test(finalUrl)) throw new CaptureError('unreachable');

    const title = (await page.title()).trim();
    const text = (await page.evaluate(() => (document.body ? document.body.innerText : ''))).slice(0, TEXT_CAP);
    const siteName = await page.evaluate(() => document.querySelector('meta[property="og:site_name"]')?.content || '');
    const publisher = siteName.trim() || new URL(finalUrl).hostname.replace(/^www\./, '');
    const {data} = await cdp.send('Page.captureSnapshot', {format: 'mhtml'});
    const preview = await page.screenshot({type: 'jpeg', quality: 80});
    if (tooLarge) throw new CaptureError('too_large');

    await fs.mkdir(outDir, {recursive: true});
    await fs.writeFile(path.join(outDir, 'original.mhtml'), data);
    await fs.writeFile(path.join(outDir, 'text.txt'), text);
    await fs.writeFile(path.join(outDir, 'preview.jpg'), preview);
    await fs.writeFile(path.join(outDir, 'meta.json'), JSON.stringify({title, finalUrl, publisher}));
  } finally {
    await browser.close().catch(() => {});
    proxy.close();
  }
}

async function readOptions() {
  if (process.stdin.isTTY) return {};
  let raw = '';
  for await (const chunk of process.stdin) raw += chunk;
  return raw.trim() ? JSON.parse(raw) : {};
}

async function main() {
  const [cmd, url, outDir] = process.argv.slice(2);
  if (cmd !== 'snapshot' || !url || !outDir) {
    console.error('usage: node tools/capture.mjs snapshot <url> <outDir>');
    process.exit(2);
  }
  const opts = await readOptions();
  const timeoutMs = Number(opts.timeoutMs) > 0 ? Number(opts.timeoutMs) : 30_000;
  // Hard stop in case snapshot or screenshot hangs after the page loaded.
  const watchdog = setTimeout(() => { console.log(JSON.stringify({error: 'timeout'})); process.exit(1); }, timeoutMs + 30_000);
  try {
    await snapshot(url, outDir, {allowHosts: Array.isArray(opts.allowHosts) ? opts.allowHosts : [], timeoutMs});
    clearTimeout(watchdog);
    process.exit(0);
  } catch (e) {
    if (!(e instanceof CaptureError)) console.error(e?.stack || String(e));
    console.log(JSON.stringify({error: e instanceof CaptureError ? e.code : 'unreachable'}));
    process.exit(1);
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) main();
