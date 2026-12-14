#!/usr/bin/env node
// Web capture for the source store (tools/reel/sources.py). Not a user command:
//   node tools/capture.mjs snapshot <url> <outDir>
// Options come as JSON on stdin ({allowHosts: ["host:port"], timeoutMs}); only the tests pass allowHosts.
// Writes original.mhtml, text.txt, preview.jpg, meta.json into outDir and exits 0,
// or prints {"error": "<code>"} and exits 1 (blocked | timeout | too_large | unreachable | bad_url).
//   node tools/capture.mjs shot <mhtml> <quote> <out.png>
// Reopens a saved snapshot offline with JavaScript off, finds the quote and screenshots the block that holds it.
// Prints {"rects": [[x, y, w, h], ...]} (the quote's line boxes as fractions of the image, reading order) and exits 0,
// or prints {"error": "quote_not_found" | "unreadable" | "timeout"} and exits 1 without writing out.png.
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

const SHOT_PAD = 16; // CSS px of margin around the passage
const SHOT_MAX_SPAN = 320; // CSS px of context kept above and below the quote when its block is taller

// Runs inside the page (JavaScript is off for the page itself; page.evaluate still works). Folds text like
// normalize() in tools/reel/sources.py and maps the folded quote back to a DOM Range across text nodes.
function locateQuote({quote, pad, maxSpan}) {
  const MAP = {};
  for (const c of '\u2018\u2019\u201a\u201b\u2032') MAP[c] = "'";
  for (const c of '\u201c\u201d\u201e\u201f\u2033\u00ab\u00bb') MAP[c] = '"';
  for (const c of '\u2010\u2011\u2012\u2013\u2014\u2015\u2212') MAP[c] = '-';
  const HYPHEN_BREAK = /[-\u2010\u2011][^\S\n]*\n\s*/y;
  const SPACE = /\s/;
  const fold = text => {
    const out = [], where = [];
    let i = 0;
    while (i < text.length) {
      const c = text[i];
      if (c === '\u00ad') { i++; continue; }
      HYPHEN_BREAK.lastIndex = i;
      if (HYPHEN_BREAK.exec(text)) { i = HYPHEN_BREAK.lastIndex; continue; }
      if (SPACE.test(c)) {
        let j = i;
        while (j < text.length && (SPACE.test(text[j]) || text[j] === '\u00ad')) j++;
        if (out.length && out[out.length - 1] !== ' ') { out.push(' '); where.push(i); }
        i = j;
        continue;
      }
      const ch = String.fromCodePoint(text.codePointAt(i));
      const low = (MAP[ch] ?? ch).toLowerCase();
      for (let q = 0; q < low.length; q++) { out.push(low[q]); where.push(i); } // UTF-16 units, like indexOf
      i += ch.length;
    }
    if (out.length && out[out.length - 1] === ' ') { out.pop(); where.pop(); }
    return {text: out.join(''), where};
  };

  // The visible text as innerText would give it: a line break between blocks and at <br>, nothing hidden.
  const SKIP = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE', 'TEXTAREA', 'SELECT', 'OPTION']);
  const blockOf = el => {
    for (let e = el; e && e !== document.body; e = e.parentElement) {
      const d = getComputedStyle(e).display;
      if (!d.startsWith('inline') && d !== 'contents') return e;
    }
    return document.body;
  };
  const raw = [], from = [], to = []; // per UTF-16 unit of raw: [node, offset] at its start and end, or null
  const push = (s, a, b) => { for (let q = 0; q < s.length; q++) { raw.push(s[q]); from.push(a); to.push(b); } };
  let lastBlock = null;
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (node.nodeType === Node.ELEMENT_NODE) {
      if (node.tagName === 'BR') push('\n', null, null);
      continue;
    }
    const parent = node.parentElement;
    if (!parent || SKIP.has(parent.tagName) || parent.closest('script,style,noscript,template')) continue;
    if (!parent.checkVisibility({visibilityProperty: true, checkVisibilityCSS: true})) continue;
    const block = blockOf(parent);
    if (lastBlock && block !== lastBlock) push('\n', null, null);
    lastBlock = block;
    for (const m of node.data.matchAll(/\P{M}\p{M}*|\p{M}+/gu)) {
      push(m[0].normalize('NFC'), [node, m.index], [node, m.index + m[0].length]);
    }
  }
  const doc = fold(raw.join(''));
  const needle = fold(quote.normalize('NFC')).text;
  if (!needle) return null;

  for (let k = doc.text.indexOf(needle); k !== -1; k = doc.text.indexOf(needle, k + 1)) {
    const a = from[doc.where[k]], b = to[doc.where[k + needle.length - 1]];
    if (!a || !b) continue;
    const range = document.createRange();
    range.setStart(a[0], a[1]);
    range.setEnd(b[0], b[1]);
    const lines = [];
    for (const r of range.getClientRects()) {
      if (r.width < 0.5 || r.height < 0.5) continue;
      const last = lines[lines.length - 1];
      const overlap = last ? Math.min(last.bottom, r.bottom) - Math.max(last.top, r.top) : 0;
      if (last && overlap > 0.5 * Math.min(last.bottom - last.top, r.height)) {
        Object.assign(last, {left: Math.min(last.left, r.left), right: Math.max(last.right, r.right),
          top: Math.min(last.top, r.top), bottom: Math.max(last.bottom, r.bottom)});
      } else {
        lines.push({left: r.left, right: r.right, top: r.top, bottom: r.bottom});
      }
    }
    if (!lines.length) continue;
    const sx = window.scrollX, sy = window.scrollY;
    const common = range.commonAncestorContainer;
    const box = blockOf(common.nodeType === Node.ELEMENT_NODE ? common : common.parentElement).getBoundingClientRect();
    const qTop = Math.min(...lines.map(l => l.top)), qBottom = Math.max(...lines.map(l => l.bottom));
    const left = Math.min(box.left, ...lines.map(l => l.left)) - pad;
    const right = Math.max(box.right, ...lines.map(l => l.right)) + pad;
    const top = Math.max(box.top, qTop - maxSpan) - pad;
    const bottom = Math.min(Math.max(box.bottom, qBottom), qBottom + maxSpan) + pad;
    const pageW = document.documentElement.scrollWidth, pageH = document.documentElement.scrollHeight;
    const x = Math.max(0, Math.floor(left + sx)), y = Math.max(0, Math.floor(top + sy));
    const clip = {x, y, width: Math.min(pageW, Math.ceil(right + sx)) - x, height: Math.min(pageH, Math.ceil(bottom + sy)) - y};
    if (clip.width < 1 || clip.height < 1) continue;
    return {clip, lines: lines.map(l => [l.left + sx, l.top + sy, l.right - l.left, l.bottom - l.top])};
  }
  return null;
}

export async function shot(mhtml, quote, out, {timeoutMs = 30_000} = {}) {
  const fileUrl = pathToFileURL(path.resolve(mhtml)).href;
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({javaScriptEnabled: false, offline: true, serviceWorkers: 'block',
      acceptDownloads: false, viewport: {width: 1280, height: 800}, deviceScaleFactor: 2});
    // Only the snapshot file itself may load: no network, no other local file (a meta refresh cannot reach one).
    await context.route('**/*', r => (r.request().url() === fileUrl ? r.continue() : r.abort()));
    const page = await context.newPage();
    try {
      await page.goto(fileUrl, {waitUntil: 'load', timeout: timeoutMs});
    } catch (e) {
      throw new CaptureError(e.name === 'TimeoutError' ? 'timeout' : 'unreadable');
    }
    if (page.url() !== fileUrl) throw new CaptureError('unreadable');
    const found = await page.evaluate(locateQuote, {quote, pad: SHOT_PAD, maxSpan: SHOT_MAX_SPAN});
    if (!found) throw new CaptureError('quote_not_found');
    const {clip} = found;
    const png = await page.screenshot({type: 'png', fullPage: true, clip});
    const rects = found.lines.map(([x, y, w, h]) => [(x - clip.x) / clip.width, (y - clip.y) / clip.height, w / clip.width, h / clip.height]);
    await fs.writeFile(out, png);
    return {rects};
  } finally {
    await browser.close().catch(() => {});
  }
}

async function readOptions() {
  if (process.stdin.isTTY) return {};
  let raw = '';
  for await (const chunk of process.stdin) raw += chunk;
  return raw.trim() ? JSON.parse(raw) : {};
}

async function mainShot([mhtml, quote, out]) {
  const opts = await readOptions();
  const timeoutMs = Number(opts.timeoutMs) > 0 ? Number(opts.timeoutMs) : 30_000;
  const watchdog = setTimeout(() => { console.log(JSON.stringify({error: 'timeout'})); process.exit(1); }, timeoutMs + 30_000);
  try {
    const result = await shot(mhtml, quote, out, {timeoutMs});
    clearTimeout(watchdog);
    console.log(JSON.stringify(result));
    process.exit(0);
  } catch (e) {
    if (!(e instanceof CaptureError)) console.error(e?.stack || String(e));
    console.log(JSON.stringify({error: e instanceof CaptureError ? e.code : 'unreadable'}));
    process.exit(1);
  }
}

async function main() {
  const [cmd, url, outDir] = process.argv.slice(2);
  if (cmd === 'shot' && process.argv.length === 6) return mainShot(process.argv.slice(3));
  if (cmd !== 'snapshot' || !url || !outDir) {
    console.error('usage: node tools/capture.mjs snapshot <url> <outDir> | shot <mhtml> <quote> <out.png>');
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
