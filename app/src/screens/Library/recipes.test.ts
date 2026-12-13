import {expect, it} from 'vitest';
import {recipes, findRecipes} from '../../../shared/recipes.ts';

it('links the complete Shotcraft snapshot', () => {
  expect(new Set(recipes.map((r) => r.id)).size).toBe(124);
  const clips = recipes.flatMap((r) => r.variants);
  expect(clips).toHaveLength(150);
  expect(new Set(clips.map((c) => c.url)).size).toBe(150);
  for (const r of recipes) {
    expect(r.variants.length).toBeGreaterThan(0);
    expect(r.guide && r.title && r.intent && r.group).toBeTruthy();
    expect(r.source).toContain(r.id + '.md');
    for (const clip of r.variants)
      expect(clip.url).toMatch(/^https:\/\/vincentwei1021\.github\.io\/video-shotcraft\/media\/[\w-]+\.mp4$/);
  }
});

it.each([
  ['minh họa quá trình tạo một bài quảng cáo', 'product-card-progressive-assemble'],
  ['thu nho tieu de thanh nhan', 'title-demote-to-label'],
  ['chỉ ra chỗ cần sửa', 'scanline-annotate-focus'],
  ['quét và đánh dấu lỗi', 'scanline-annotate-focus'],
  ['tape-scroll-fixed-pointer', 'gauge-readout-moves'],
])('searches by %s', (query, id) => expect(findRecipes(query)[0]?.id).toBe(id));
it('returns an empty search result for unknown terms', () => expect(findRecipes('xyz123')).toEqual([]));
