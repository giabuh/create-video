import {describe, expect, it} from 'vitest';
import {loadPrefs, savePrefs} from './newVideoPrefs.ts';

const mem = () => { const m = new Map<string, string>(); return {getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v)}; };

describe('new video prefs', () => {
  it('defaults to ad and doc', () => expect(loadPrefs(mem())).toEqual({kind: 'ad', format: 'doc'}));
  it('remembers the last kind and format', () => {
    const s = mem();
    savePrefs('knowledge', 'ngang', s);
    expect(loadPrefs(s)).toEqual({kind: 'knowledge', format: 'ngang'});
  });
  it('ignores unknown stored values', () => {
    const s = mem();
    s.setItem('newVideo.kind', 'explainer');
    s.setItem('newVideo.format', 'square');
    expect(loadPrefs(s)).toEqual({kind: 'ad', format: 'doc'});
  });
  it('survives blocked storage and no storage', () => {
    const boom = {getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); }};
    expect(loadPrefs(boom)).toEqual({kind: 'ad', format: 'doc'});
    expect(() => savePrefs('ad', 'doc', boom)).not.toThrow();
    expect(loadPrefs(undefined)).toEqual({kind: 'ad', format: 'doc'});
  });
});
