import {describe, expect, it} from 'vitest';
import {findMedia, fold} from './search.ts';
import {findRecipes, recipes} from './recipes.ts';
import type {LibraryEntry, LibraryIndex} from './types.ts';

const entry = (over: Partial<LibraryEntry> & {visibleText?: string[]}): LibraryEntry => ({
  type: 'image', duration: null, width: 1080, height: 1920, orientation: 'portrait', description: '', tags: [], goodRanges: [], ...over,
});
const index: LibraryIndex = {
  'a.jpg': entry({description: 'Học viên trong lớp học AutoCAD', tags: ['lớp học', 'thực hành']}),
  'b.mp4': entry({type: 'video', duration: 4, orientation: 'landscape', description: 'Giảng viên đào tạo kế toán', tags: ['giảng viên']}),
  'c.jpg': entry({description: 'Bảng hiệu trung tâm', visibleText: ['TRUNG TÂM ĐÀO TẠO SAO VIỆT']}),
  'd.jpg': entry({orientation: 'square', description: 'Lớp học buổi tối', tags: []}),
};
const names = (r: {name: string}[]) => r.map((x) => x.name);

describe('fold', () => {
  it('lowers, strips accents and folds đ', () => expect(fold('Lớp Đào TẠO')).toBe('lop dao tao'));
});

describe('findMedia', () => {
  it('finds accented text with an unaccented query', () => expect(names(findMedia(index, {}, {text: 'lop hoc'}))).toEqual(['a.jpg', 'd.jpg']));
  it('gives the same result with and without accents', () =>
    expect(findMedia(index, {}, {text: 'đào tạo'})).toEqual(findMedia(index, {}, {text: 'dao tao'})));
  it('matches a term found only in visibleText', () => expect(names(findMedia(index, {}, {text: 'sao viet'}))).toEqual(['c.jpg']));
  it('requires every term', () => {
    expect(names(findMedia(index, {}, {text: 'lop autocad'}))).toEqual(['a.jpg']);
    expect(findMedia(index, {}, {text: 'lop zzz'})).toEqual([]);
  });
  it('filters by type and orientation', () => {
    expect(names(findMedia(index, {}, {text: 'dao tao', type: 'video'}))).toEqual(['b.mp4']);
    expect(names(findMedia(index, {}, {text: 'lop hoc', orientation: 'square'}))).toEqual(['d.jpg']);
    expect(names(findMedia(index, {}, {text: '', type: 'image', orientation: 'portrait'}))).toEqual(['a.jpg', 'c.jpg']);
  });
  it('ranks by matching fields, then use count, then name', () => {
    // a.jpg matches in description and tags (2), d.jpg only in description (1)
    expect(findMedia(index, {'a.jpg': 5}, {text: 'lop hoc'})).toEqual([{name: 'a.jpg', score: 2}, {name: 'd.jpg', score: 1}]);
    const twins: LibraryIndex = {'z.jpg': entry({description: 'lớp'}), 'y.jpg': entry({description: 'lớp'}), 'x.jpg': entry({description: 'lớp'})};
    expect(names(findMedia(twins, {'x.jpg': 2}, {text: 'lop'}))).toEqual(['y.jpg', 'z.jpg', 'x.jpg']);
  });
  it('returns everything least used first for empty text, index order on ties', () =>
    expect(names(findMedia(index, {'a.jpg': 3, 'c.jpg': 1}, {text: '  '}))).toEqual(['b.mp4', 'd.jpg', 'c.jpg', 'a.jpg']));
  it('does not throw on entries without tags or visibleText', () => {
    const bare = {'e.jpg': {...entry({description: 'lớp'}), tags: undefined} as unknown as LibraryEntry};
    expect(names(findMedia(bare, {}, {text: 'lop'}))).toEqual(['e.jpg']);
  });
});

describe('recipe search after sharing fold', () => {
  // the normalize recipes.ts defined before it imported fold
  const old = (s: string) => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replaceAll('đ', 'd').replace(/[^a-z0-9]+/g, ' ').trim();
  const now = (s: string) => fold(s).replace(/[^a-z0-9]+/g, ' ').trim();
  it('normalizes every recipe text the same way', () => {
    const texts = recipes.flatMap((r) => [r.title, r.intent, r.group, r.id, ...r.variants.flatMap((v) => [v.key, v.label])]);
    for (const t of [...texts, 'Đếm SỐ', 'chữ & tiêu đề', '  ']) expect(now(t)).toBe(old(t));
  });
  it.each([
    ['transition', ['gradient-transition', 'line-carry-transition', 'transition-hidden-cut']],
    ['chu tieu de', ['blur-slide', 'lead-word-zoom-assemble', 'title-demote-to-label']],
    ['số liệu', ['before-after-slider-scrub', 'chart-live-moves', 'gauge-readout-moves']],
  ])('keeps the top results for %s', (q, top) => expect(findRecipes(q).slice(0, 3).map((r) => r.id)).toEqual(top));
});
