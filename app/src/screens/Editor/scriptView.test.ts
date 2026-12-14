import {describe, expect, it} from 'vitest';
import type {ScriptCheck, ScriptPayload} from '../../../shared/types.ts';
import {emptyWorkspace} from '../../../shared/workspace.ts';
import {APPROVE_MESSAGE, canApprove, chooseMessage, defaultStage, findingsFor, hasScript, scriptTag} from './scriptView.ts';

const check = (over: Partial<ScriptCheck> = {}): ScriptCheck => ({errors: [], warnings: [], estimate: {beats: {}, total: 0}, hash: 'h', approved: false, ...over});
const payload = (over: Partial<ScriptPayload> = {}): ScriptPayload => ({
  script: {version: 1, status: 'review'}, check: check(), rev: 'r', broken: null, titles: {roles: {}, frameworks: {}}, sources: {}, ...over,
});

describe('script view helpers', () => {
  it('tags and messages', () => {
    expect(scriptTag('hook')).toBe('[kịch bản · câu hook] ');
    expect(chooseMessage({id: 'd2', framework: 'announce', hook: 'Khai giảng lớp mới', premise: 'p'})).toBe('Tôi chọn hướng d2: Khai giảng lớp mới');
    expect(APPROVE_MESSAGE).toBe('Tôi duyệt kịch bản.');
  });

  it('suggests the first stage that needs the creator, including frame review', () => {
    const state = emptyWorkspace();
    const approved = payload({check: check({approved: true})});
    expect(defaultStage(undefined, 3, state)).toBe(4);
    expect(defaultStage(payload({script: null, check: null}), 3, state)).toBe(4);
    expect(defaultStage(payload({script: null, check: null, broken: 'hỏng'}), 3, state)).toBe(2);
    expect(defaultStage(payload({script: {version: 1, status: 'directions'}}), 0, state)).toBe(1);
    expect(defaultStage(payload(), 0, state)).toBe(2);
    expect(defaultStage(approved, 0, state)).toBe(3);
    expect(defaultStage(approved, 4, state)).toBe(4);
    expect(defaultStage(approved, 4, {...state, paused: true})).toBe(3);
    expect(defaultStage(approved, 4, {...state, reviewFrames: true})).toBe(3);
    expect(defaultStage(approved, 4, {...state, reviewFrames: true, framesApproved: 'h'})).toBe(4);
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
