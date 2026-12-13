import {it, expect} from 'vitest';
import {mergeEdits} from './merge.ts';

const base = {
  scenes: [
    {id: 'intro', caption: 'A', duration: 1},
    {id: 'next', caption: 'B', duration: 4},
  ],
};
it('keeps an independent edit while reconciling a reorder and a server edit', () => {
  const mine = structuredClone(base),
    theirs = structuredClone(base);
  mine.scenes[0].duration = 3;
  theirs.scenes[0].caption = 'AI';
  theirs.scenes.reverse();
  expect(mergeEdits(base, mine, theirs)).toEqual({
    value: {scenes: [base.scenes[1], {id: 'intro', caption: 'AI', duration: 3}]},
    conflicts: [],
  });
});
it('flags overlapping text and delete vs edit without dropping unrelated edits', () => {
  const mine = structuredClone(base),
    theirs = structuredClone(base);
  mine.scenes[0].caption = 'mine';
  theirs.scenes[0].caption = 'other';
  mine.scenes.pop();
  theirs.scenes[1].duration = 6;
  expect(mergeEdits(base, mine, theirs)).toEqual({value: mine, conflicts: ['scenes.intro.caption', 'scenes.next']});
});
