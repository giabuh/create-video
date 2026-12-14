import {describe, expect, it} from 'vitest';
import type {ScriptFile, SourceInfo} from '../../../shared/types.ts';
import {beatSources, chipTitle, safeLink, scriptSources} from './scriptView.ts';

const src = (title: string, extra: Partial<SourceInfo> = {}): SourceInfo =>
  ({title, url: 'https://example.org/a', publisher: 'Pub', kind: 'web', retrieved: '2026-12-14', addedBy: 'assistant', ...extra});
const base: ScriptFile = {version: 1, status: 'review', beats: [{id: 'b1', role: 'hook', text: 'x'}, {id: 'b2', role: 'proof', text: 'y'}, {id: 'b3', role: 'cta', text: 'z'}]};
const claim = (id: string, source: string, beats: string[]) => ({id, source, quote: 'q'.repeat(20), text: 't', beats});

describe('beatSources', () => {
  it('returns nothing for a script without sourcing', () => {
    expect(beatSources(base, {}, 'b1')).toEqual({claims: [], label: null});
  });
  it('pairs each claim of the beat with its source, null when unknown', () => {
    const c1 = claim('c1', 'meta-1', ['b1', 'b2']), c2 = claim('c2', 'gone-2', ['b1']), c3 = claim('c3', 'meta-1', ['b2']);
    const script = {...base, sourcing: {claims: [c1, c2, c3]}};
    const meta = src('Meta');
    expect(beatSources(script, {'meta-1': meta}, 'b1')).toEqual({claims: [{claim: c1, source: meta}, {claim: c2, source: null}], label: null});
    expect(beatSources(script, {'meta-1': meta}, 'b3')).toEqual({claims: [], label: null});
  });
  it('reads the advice or bridge label', () => {
    const script = {...base, sourcing: {labels: {b1: 'advice' as const, b2: 'bridge' as const}}};
    expect(beatSources(script, {}, 'b1').label).toBe('advice');
    expect(beatSources(script, {}, 'b2').label).toBe('bridge');
    expect(beatSources(script, {}, 'b3').label).toBeNull();
  });
  it('tolerates malformed sourcing and prototype keys', () => {
    const bad = {...base, sourcing: {claims: 'x', labels: ['advice']}} as unknown as ScriptFile;
    expect(beatSources(bad, {}, 'b1')).toEqual({claims: [], label: null});
    const odd = {...base, sourcing: {claims: [null, {id: 'c1', source: 'constructor', quote: 'q', text: 't', beats: 'b1'}, {id: 'c3', source: 'x', quote: {}, text: 't', beats: ['b1']}, claim('c2', 'constructor', ['b1'])], labels: {b1: 'other'}}} as unknown as ScriptFile;
    const r = beatSources(odd, {}, 'b1');
    expect(r.claims).toHaveLength(1);
    expect(r.claims[0].source).toBeNull();
    expect(r.label).toBeNull();
    expect(beatSources(base, {}, 'toString').label).toBeNull();
  });
});

describe('scriptSources', () => {
  it('is empty without sourcing', () => {
    expect(scriptSources(base, {x: src('X')})).toEqual([]);
  });
  it('lists known sources once, counting the existing lines that cite each', () => {
    const script = {...base, sourcing: {sources: ['b-src', 'listed-only', 'unknown'], claims: [
      claim('c1', 'a-src', ['b1', 'b2']), claim('c2', 'a-src', ['b2']), claim('c3', 'b-src', []), claim('c4', 'a-src', ['nope']),
    ]}};
    const out = scriptSources(script, {'a-src': src('Bài A'), 'b-src': src('bài b'), 'listed-only': src('Chỉ liệt kê')});
    expect(out.map(s => [s.id, s.claims])).toEqual([['a-src', 2], ['b-src', 0], ['listed-only', 0]]);
    expect(out[0]).toMatchObject({title: 'Bài A', publisher: 'Pub'});
  });
  it('sorts by title, falling back to the id for a blank title', () => {
    const script = {...base, sourcing: {sources: ['zz', 'mm', 'aa']}};
    const out = scriptSources(script, {zz: src('Ánh'), mm: src('  '), aa: src('Bình')});
    expect(out.map(s => s.id)).toEqual(['zz', 'aa', 'mm']);
  });
  it('puts creator-supplied sources first when the payload says who added them', () => {
    const script = {...base, sourcing: {sources: ['a', 'b', 'c', 'd']}};
    const out = scriptSources(script, {a: src('A'), b: src('B', {addedBy: 'creator'}), c: src('C'), d: src('Ă', {addedBy: 'creator'})});
    expect(out.map(s => s.id)).toEqual(['d', 'b', 'a', 'c']);
  });
  it('sorts by the full title, not the shortened chip title', () => {
    const head = 'Báo cáo thương mại điện tử 2';  // 28 characters shared by both titles
    const script = {...base, sourcing: {sources: ['late', 'early']}};
    const out = scriptSources(script, {late: src(head + '026 quý IV'), early: src(head + '026 quý I')});
    expect(out.map(s => s.id)).toEqual(['early', 'late']);
  });
});

describe('chipTitle', () => {
  it('keeps titles up to 28 characters and cuts longer ones with an ellipsis', () => {
    expect(chipTitle('a'.repeat(28), 'id')).toBe('a'.repeat(28));
    expect(chipTitle('a'.repeat(29), 'id')).toBe('a'.repeat(28) + '…');
    expect(chipTitle('Chính sách quảng cáo của Meta năm 2026', 'id')).toBe('Chính sách quảng cáo của Met…');
  });
  it('falls back to the id for a null or blank title', () => {
    expect(chipTitle(null, 'meta-ads-1')).toBe('meta-ads-1');
    expect(chipTitle('   ', 'meta-ads-1')).toBe('meta-ads-1');
  });
});

describe('safeLink', () => {
  it('allows only http and https urls', () => {
    expect(safeLink('https://example.org/x?y=1')).toBe('https://example.org/x?y=1');
    expect(safeLink('http://example.org')).toBe('http://example.org/');
    for (const bad of ['javascript:alert(1)', 'JAVASCRIPT:alert(1)', 'data:text/html,x', 'file:///etc/passwd', '//example.org', 'example.org', '', null, undefined])
      expect(safeLink(bad)).toBeNull();
  });
});
