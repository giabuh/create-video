import {spawn} from 'node:child_process';
import {availableParallelism, getPriority} from 'node:os';
import {describe, expect, it} from 'vitest';
import {background, canSplit, draftTabs, exportChunks, tabsPerChunk} from './resources.ts';

describe('render resources', () => {
  it('uses at most two tabs for checks and six only for eligible exports', () => {
    expect(draftTabs).toBe(Math.min(availableParallelism(), 2));
    expect(exportChunks * tabsPerChunk).toBe(6);
    expect(canSplit(300, 3000, 8)).toBe(true);
    expect(canSplit(299, 3000, 8)).toBe(false);
    expect(canSplit(300, 2999, 8)).toBe(false);
    expect(canSplit(300, NaN, 8)).toBe(false);
    expect(canSplit(300, 3000, 4)).toBe(false);
  });

  it.runIf(process.platform === 'linux')('lowers only child priority and respects an existing lower priority', () => {
    const parent = getPriority(0);
    const child = spawn(process.execPath, ['-e', 'setTimeout(() => {}, 5000)']);
    try {
      background(undefined);
      background(child.pid);
      expect(getPriority(child.pid!)).toBe(Math.max(8, parent));
      expect(getPriority(0)).toBe(parent);
    } finally { child.kill(); }
  });
});
