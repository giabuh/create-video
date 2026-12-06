import {describe, expect, it} from 'vitest';
import {matchSkills} from './skillPicker.ts';

const skills = [{name: 'make-reel', description: 'a'}, {name: 'ffmpeg-skill', description: 'b'}];
describe('matchSkills', () => {
  it('opens on a leading slash and filters by name', () => {
    expect(matchSkills('/', skills)).toHaveLength(2);
    expect(matchSkills('/mak', skills)).toEqual([skills[0]]);
  });
  it('is closed once a space is typed or the slash is not first', () => {
    expect(matchSkills('/make-reel x', skills)).toBeNull();
    expect(matchSkills('hi /m', skills)).toBeNull();
  });
});
