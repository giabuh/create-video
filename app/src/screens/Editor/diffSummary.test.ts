import {describe, expect, it} from 'vitest';
import type {Storyboard} from '../../../shared/types.ts';
import {summarizeChange} from './diffSummary.ts';

const a: Storyboard = {scenes: [{id: 's1', say: 'a', caption: 'A'}, {id: 's2', say: 'b', caption: 'B'}]};

describe('summarizeChange', () => {
  it('empty when equal', () => expect(summarizeChange(a, structuredClone(a))).toBe(''));
  it('changed say and caption', () => {
    expect(summarizeChange(a, {scenes: [{...a.scenes[0], say: 'x'}, {...a.scenes[1], caption: 'y'}]}))
      .toBe('AI vừa đổi: cảnh s1 (lời đọc), cảnh s2 (chữ hiện)');
  });
  it('added and removed', () => {
    expect(summarizeChange(a, {scenes: [a.scenes[0], {id: 's5', say: ''}]})).toBe('AI vừa đổi: thêm cảnh s5, xoá cảnh s2');
  });
  it('reordered', () => expect(summarizeChange(a, {scenes: [a.scenes[1], a.scenes[0]]})).toBe('AI vừa đổi: đổi thứ tự cảnh'));
});
