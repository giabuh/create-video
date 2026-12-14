import {describe, expect, it} from 'vitest';
import {cpuPercent, linuxTimes, parseMeminfo, parseNvidia, systemStats} from './system.ts';

describe('system stats', () => {
  it('cpu % from two samples', () => {
    expect(cpuPercent({idle: 100, total: 200}, {idle: 130, total: 300})).toBe(70);
    expect(cpuPercent({idle: 1, total: 1}, {idle: 1, total: 1})).toBe(0);
  });
  it('excludes I/O wait from busy time and never double counts guest CPU', () => {
    const first = linuxTimes('cpu  10 0 10 20 60 0 0 0 4 0\ncpu0 1 2 3 4 5 6 7 8')!;
    const second = linuxTimes('cpu  35 0 15 30 120 0 0 0 9 0')!;
    expect(first).toEqual({idle: 80, total: 100, wait: 60});
    expect(cpuPercent(first, second)).toBe(30);
    expect(linuxTimes('')).toBeNull();
  });
  it('shares the same reading between simultaneous requests', async () => {
    const result = systemStats();
    expect(systemStats()).toBe(result);
    await result;
  });
  it('ram used = total - available', () => {
    expect(parseMeminfo('MemTotal:       16384000 kB\nMemFree:  100 kB\nMemAvailable:    8192000 kB\n')).toEqual({usedMiB: 8000, totalMiB: 16000});
    expect(parseMeminfo('')).toBeNull();
  });
  it('first nvidia-smi line', () => {
    expect(parseNvidia('16, 3356, 4096, 22, [N/A], NVIDIA GeForce GTX 1650\n')).toEqual({percent: 16, usedMiB: 3356, totalMiB: 4096, encoder: 22, decoder: null, name: 'NVIDIA GeForce GTX 1650'});
    expect(parseNvidia('')).toBeNull();
  });
});
