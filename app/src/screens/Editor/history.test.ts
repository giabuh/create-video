import {describe, expect, it} from 'vitest';
import type {Storyboard} from '../../../shared/types.ts';
import {createHistory, editKey} from './history.ts';

const sb = (n: number): Storyboard => ({scenes: [{id: 's1', say: String(n)}]});

describe('history', () => {
  it('limit drops the oldest', () => {
    const h = createHistory(3);
    for (let i = 0; i < 5; i++) h.push(sb(i));
    const got: number[] = [];
    let cur = sb(9);
    for (let r = h.undo(cur); r; r = h.undo(cur)) { got.push(Number(r.scenes[0].say)); cur = r; }
    expect(got).toEqual([4, 3, 2]);
  });
  it('AI adopt then local edit needs two undos to reach the pre-AI state', () => {
    const h = createHistory();
    h.push(sb(0)); // before adopting the AI change
    h.push(sb(1)); // before the local edit on top of it
    const a = h.undo(sb(2))!, b = h.undo(a)!;
    expect([a.scenes[0].say, b.scenes[0].say]).toEqual(['1', '0']);
  });
  it('redo restores and a new push clears redo', () => {
    const h = createHistory();
    h.push(sb(0));
    const u = h.undo(sb(1))!;
    expect(h.redo(u)!.scenes[0].say).toBe('1');
    h.undo(sb(1));
    h.push(sb(5));
    expect(h.redo(sb(6))).toBeNull();
  });
  it('conflict: the pushed local storyboard is recovered by undo', () => {
    const h = createHistory();
    h.push(sb(7)); // discarded local edit
    expect(h.undo(sb(0))!.scenes[0].say).toBe('7');
    expect(h.redo(sb(7))!.scenes[0].say).toBe('0');
  });
  it('coalesces a burst on the same key within the gap, not across keys or time', () => {
    let t = 0;
    const h = createHistory(50, 1000, () => t);
    h.push(sb(0), 's1.say'); t = 300; h.push(sb(1), 's1.say'); t = 600; h.push(sb(2), 's1.say');
    t = 700; h.push(sb(3), 's1.caption'); t = 5000; h.push(sb(4), 's1.caption');
    const got: number[] = [];
    let cur = sb(9);
    for (let r = h.undo(cur); r; r = h.undo(cur)) { got.push(Number(r.scenes[0].say)); cur = r; }
    expect(got).toEqual([4, 3, 0]);
  });
});

describe('editKey', () => {
  const a: Storyboard = {scenes: [{id: 's1', say: 'a'}, {id: 's2', say: 'b'}]};
  it('single field of single scene', () => {
    expect(editKey(a, {scenes: [a.scenes[0], {...a.scenes[1], say: 'c'}]})).toBe('s2.say');
  });
  it('structural changes have no key', () => {
    expect(editKey(a, {scenes: [a.scenes[1], a.scenes[0]]})).toBeUndefined();
    expect(editKey(a, {scenes: [a.scenes[0]]})).toBeUndefined();
  });
});
