import {mkdir, readdir, writeFile} from 'node:fs/promises';
import path from 'node:path';
import {describe, expect, it} from 'vitest';
import {makeTestRoot} from './testRoot.ts';
import {sweepTempRenders} from './sweep.ts';

describe('sweepTempRenders', () => {
  it('deletes leftover temp render files and keeps finished renders', async () => {
    const root = await makeTestRoot();
    const dir = path.join(root, 'projects/p1');
    const junk = ['reel-v3.tmp.mp4', 'reel-v3.lim.mp4', 'reel-v3.0.mp4', 'reel-v3.0.mp4.ts', 'reel-v3.0.aac', 'reel-v3.tmp.mp4.1.mp4', 'reel-v3.tmp.mp4.1.mp4.ts', 'reel-v3.tmp.mp4.1.aac'];
    const keep = ['reel-v3.mp4', 'reel-v3.storyboard.json', 'reel-v2.mp4', 'storyboard.json'];
    for (const f of [...junk, ...keep]) await writeFile(path.join(dir, f), 'x');
    await mkdir(path.join(root, 'projects/empty'), {recursive: true});
    const deleted = await sweepTempRenders(path.join(root, 'projects'));
    expect(deleted.map(f => path.basename(f)).sort()).toEqual([...junk].sort());
    expect((await readdir(dir)).sort()).toEqual([...keep, 'storyboard.json'].filter((f, i, a) => a.indexOf(f) === i).sort());
  });
  it('returns [] when the projects dir is missing', async () => {
    expect(await sweepTempRenders('/nonexistent/projects-dir')).toEqual([]);
  });
});
