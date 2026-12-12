import {describe, expect, it} from 'vitest';
import type {ScriptCheck, ScriptPayload} from '../../../shared/types.ts';
import {APPROVE_MESSAGE, canApprove, chooseMessage, defaultPane, findingsFor, hasScript, scriptTag} from './scriptView.ts';

const check = (over: Partial<ScriptCheck> = {}): ScriptCheck => ({errors: [], warnings: [], estimate: {beats: {}, total: 0}, hash: 'h', approved: false, ...over});
const payload = (over: Partial<ScriptPayload> = {}): ScriptPayload => ({
  script: {version: 1, status: 'review'}, check: check(), rev: 'r', broken: null, titles: {roles: {}, frameworks: {}}, ...over,
});

describe('script view helpers', () => {
  it('tags and messages', () => {
    expect(scriptTag('hook')).toBe('[kịch bản · câu hook] ');
    expect(chooseMessage({id: 'd2', framework: 'announce', hook: 'Khai giảng lớp mới', premise: 'p'})).toBe('Tôi chọn hướng d2: Khai giảng lớp mới');
    expect(APPROVE_MESSAGE).toBe('Tôi duyệt kịch bản.');
  });

  it('default pane: script until approved and built; video for projects without a script', () => {
    expect(defaultPane(undefined, 3)).toBe('video');
    expect(defaultPane(payload({script: null, check: null}), 3)).toBe('video');
    expect(defaultPane(payload({script: null, check: null, broken: 'hỏng'}), 3)).toBe('script');
    expect(defaultPane(payload(), 0)).toBe('script');
    expect(defaultPane(payload({check: check({approved: true})}), 0)).toBe('script'); // approved, nothing built yet
    expect(defaultPane(payload({check: check({approved: true})}), 4)).toBe('video');
    expect(hasScript(payload())).toBe(true);
    expect(hasScript(payload({script: null, check: null}))).toBe(false);
  });

  it('approve only in review with no errors; warnings do not block', () => {
    expect(canApprove(payload())).toBe(true);
    expect(canApprove(payload({check: check({warnings: [{rule: 'roles', beat: null, message: 'm'}]})}))).toBe(true);
    expect(canApprove(payload({check: check({errors: [{rule: 'closing', beat: 'x', message: 'm'}]})}))).toBe(false);
    expect(canApprove(payload({script: {version: 1, status: 'writing'}}))).toBe(false);
  });

  it('findings are grouped by beat, null = whole script', () => {
    const c = check({errors: [{rule: 'closing', beat: 'cta', message: 'e'}], warnings: [{rule: 'throughline', beat: null, message: 'w'}, {rule: 'hook_long', beat: 'hook', message: 'h'}]});
    expect(findingsFor(c, 'cta')).toEqual({errors: [{rule: 'closing', beat: 'cta', message: 'e'}], warnings: []});
    expect(findingsFor(c, null).warnings).toHaveLength(1);
    expect(findingsFor(null, 'hook')).toEqual({errors: [], warnings: []});
  });
});
