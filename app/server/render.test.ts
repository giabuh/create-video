import {mkdirSync, mkdtempSync, utimesSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {describe, expect, it} from 'vitest';
import {repoRoot, setRepoRoot} from './paths.ts';
import {bundleKey, chunkRanges, friendlyRenderError, limiterArgs} from './render.ts';

describe('bundleKey', () => {
  it('differs per slug (each video aliases its own index) and per studio/src change', async () => {
    const prev = repoRoot(), root = mkdtempSync(path.join(tmpdir(), 'bundlekey-'));
    const put = (f: string) => { mkdirSync(path.dirname(path.join(root, f)), {recursive: true}); writeFileSync(path.join(root, f), ''); utimesSync(path.join(root, f), 1000, 1000); };
    for (const f of ['remotion.config.ts', 'src/index.ts', 'src/videos/a/index.ts', 'src/videos/b/index.ts', 'src/videos/.by-slug/a.ts', 'src/videos/.by-slug/b.ts', 'src/videos/.by-slug/.none.ts']) put(`studio/${f}`);
    setRepoRoot(root);
    try {
      const [a, b, none] = await Promise.all([bundleKey('a'), bundleKey('b'), bundleKey('plain')]);
      expect(new Set([a, b, none]).size).toBe(3);
      expect(a).toContain('.by-slug/a.ts');
      expect(none).toContain('.by-slug/.none.ts');
      expect(await bundleKey('a')).toBe(a);
      utimesSync(path.join(root, 'studio/src/index.ts'), 2000, 2000);
      expect(await bundleKey('a')).not.toBe(a);
    } finally { setRepoRoot(prev); }
  });
});

describe('chunkRanges', () => {
  it('covers every frame exactly once, in order, with no empty chunk', () => {
    for (const [total, n] of [[300, 3], [301, 3], [782, 3], [5293, 3], [4, 3], [9, 4], [1, 3]]) {
      const r = chunkRanges(total, n);
      expect(r[0][0]).toBe(0);
      expect(r.at(-1)![1]).toBe(total - 1);
      expect(r.length).toBeLessThanOrEqual(n);
      r.forEach(([a, b], i) => { expect(b).toBeGreaterThanOrEqual(a); if (i) expect(a).toBe(r[i - 1][1] + 1); });
    }
  });
});

describe('limiterArgs', () => {
  it('copies video and limits audio peaks to -1.5 dBFS', () => {
    const a = limiterArgs('in.tmp.mp4', 'out.lim.mp4');
    expect(a.slice(0, 4)).toEqual(['-v', 'error', '-y', '-i']);
    expect(a).toContain('in.tmp.mp4');
    expect(a.join(' ')).toContain('-c:v copy');
    expect(a.join(' ')).toMatch(/alimiter=limit=0\.84\d*:level=disabled/); // 10^(-1.5/20) = 0.841
    expect(a.join(' ')).toContain('-c:a aac');
    expect(a.at(-1)).toBe('out.lim.mp4');
  });
});

describe('friendlyRenderError', () => {
  it('names the file for a Remotion media-load failure and keeps the original text', () => {
    const e = friendlyRenderError(new Error('Error loading image with src http://localhost:3000/public/library/My%20clip.png: 404 Not Found'));
    expect(e.message).toContain('Thiếu file media: ');
    expect(e.message).toContain('My clip.png');
    expect(e.message).toContain('Error loading image');
  });
  it('survives a malformed percent escape', () => {
    expect(friendlyRenderError(new Error('Failed to load 100%.png (404)')).message).toContain('100%.png');
  });
  it('leaves ffmpeg, voice and unrelated errors untouched', () => {
    for (const m of ['reel-v3.tmp.mp4: No such file or directory', 'voice file not found: x.wav', 'bundle failed']) {
      const orig = new Error(m);
      expect(friendlyRenderError(orig)).toBe(orig);
    }
  });
});
