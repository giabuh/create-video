import {execFile} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {readFile} from 'node:fs/promises';
import os from 'node:os';
import {promisify} from 'node:util';
import type {SystemStats} from '../shared/types.ts';

const execFileP = promisify(execFile);
// os.cpus() omits Linux iowait from the denominator. Count it as waiting,
// and exclude guest/guest_nice which are already included in user/nice.
export function linuxTimes(stat: string) {
  const [label, ...values] = stat.split('\n', 1)[0].trim().split(/\s+/);
  const ticks = values.slice(0, 8).map(Number);
  if (label !== 'cpu' || ticks.length !== 8 || !ticks.every(Number.isFinite)) return null;
  return {idle: ticks[3] + ticks[4], wait: ticks[4], total: ticks.reduce((a, b) => a + b, 0)};
}

function cpuTimes() {
  if (process.platform === 'linux') {
    try {
      const sample = linuxTimes(readFileSync('/proc/stat', 'utf8'));
      if (sample) return sample;
    } catch { /* procfs may be unavailable */ }
  }
  return os.cpus().reduce((a, c) => {
    const t = c.times;
    return {idle: a.idle + t.idle, total: a.total + t.idle + t.user + t.nice + t.sys + t.irq, wait: null};
  }, {idle: 0, total: 0, wait: null});
}
let prev = cpuTimes();

/** % busy between two cumulative CPU samples. */
export const cpuPercent = (a: {idle: number; total: number}, b: {idle: number; total: number}): number => {
  const total = b.total - a.total;
  return total > 0 ? Math.min(100, Math.max(0, Math.round(100 * (1 - (b.idle - a.idle) / total)))) : 0;
};

/** MemAvailable counts reclaimable page cache as free; os.freemem() would show Linux as ~always full. */
export const parseMeminfo = (txt: string): {usedMiB: number; totalMiB: number} | null => {
  const kb = (k: string) => Number(new RegExp(`^${k}:\\s+(\\d+)`, 'm').exec(txt)?.[1]);
  const total = kb('MemTotal'), avail = kb('MemAvailable');
  return total && avail >= 0 ? {usedMiB: Math.round((total - avail) / 1024), totalMiB: Math.round(total / 1024)} : null;
};

/** First GPU. The video engines have their own utilization counters. */
export const parseNvidia = (out: string): SystemStats['gpu'] => {
  const [util, used, total, enc, dec, ...name] = out.split('\n')[0].split(',').map(x => x.trim());
  const percent = (s: string) => Number.isFinite(Number(s)) ? Number(s) : null;
  return total ? {percent: Number(util), usedMiB: Number(used), totalMiB: Number(total), name: name.join(','),
    encoder: percent(enc), decoder: percent(dec)} : null;
};

// Share one sample between open tabs so they do not spawn overlapping nvidia-smi
// processes or compute CPU deltas just a few milliseconds apart.
let sample: {at: number; result: Promise<SystemStats>} | undefined;
export function systemStats(): Promise<SystemStats> {
  const now = performance.now();
  if (!sample || now - sample.at >= 1500) sample = {at: now, result: measure()};
  return sample.result;
}

async function measure(): Promise<SystemStats> {
  const cur = cpuTimes();
  const cpu = (prev.wait === null) === (cur.wait === null) ? cpuPercent(prev, cur) : 0;
  const ioWait = prev.wait !== null && cur.wait !== null && cur.total > prev.total
    ? Math.max(0, Math.round(100 * (cur.wait - prev.wait) / (cur.total - prev.total))) : null;
  prev = cur;
  const mem = parseMeminfo(await readFile('/proc/meminfo', 'utf8').catch(() => ''))
    ?? {usedMiB: Math.round((os.totalmem() - os.freemem()) / 2 ** 20), totalMiB: Math.round(os.totalmem() / 2 ** 20)};
  const gpu = await execFileP('nvidia-smi', ['--query-gpu=utilization.gpu,memory.used,memory.total,utilization.encoder,utilization.decoder,name', '--format=csv,noheader,nounits'], {timeout: 3000})
    .then((r) => parseNvidia(r.stdout), () => null);
  return {cpu, ioWait, ram: mem, gpu};
}
