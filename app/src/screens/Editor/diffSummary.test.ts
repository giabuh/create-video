import {describe, expect, it} from 'vitest';
import type {Storyboard} from '../../../shared/types.ts';
import {summarizeChange} from './diffSummary.ts';

const a: Storyboard = {scenes: [{id: 'hook', say: 'a'}, {id: 'pain', say: 'b'}]};

describe('summarizeChange', () => {
  it('empty when equal', () => expect(summarizeChange(a, structuredClone(a))).toBe(''));
  it('refers to the scene by its on-screen number', () => {
    expect(summarizeChange(a, {scenes: [a.scenes[0], {...a.scenes[1], say: 'x'}]})).toBe('Đã sửa cảnh 2');
  });
  it('keeps bulk edits short even when settings also change', () => {
    const scenes = Array.from({length: 9}, (_, i) => ({id: 'scene-' + i}));
    expect(summarizeChange({scenes}, {template: 'free', scenes: scenes.map(s => ({...s, caption: 'a', motion: []}))})).toBe('Đã cập nhật 9 cảnh');
  });
  it('counts additions, removals and replacements', () => {
    expect(summarizeChange(a, {scenes: [a.scenes[0]]})).toBe('Đã xoá 1 cảnh');
    expect(summarizeChange({scenes: []}, a)).toBe('Đã thêm 2 cảnh');
    expect(summarizeChange(a, {scenes: [a.scenes[0], {id: 'new'}]})).toBe('Đã cập nhật video');
  });
  it('reordered', () => expect(summarizeChange(a, {scenes: [...a.scenes].reverse()})).toBe('Đã đổi thứ tự cảnh'));
  it('settings only', () => expect(summarizeChange(a, {...a, voice: 'new'})).toBe('Đã cập nhật video'));
  it('names a video style change, alone', () => {
    expect(summarizeChange(a, {...a, videoStyle: 'sang'})).toBe('Đã đổi phong cách video');
    expect(summarizeChange({...a, videoStyle: 'sang'}, {...a, videoStyle: 'dem', voice: 'new'})).toBe('Đã cập nhật video');
  });
});
