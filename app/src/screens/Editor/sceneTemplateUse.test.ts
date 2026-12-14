import {describe, expect, it} from 'vitest';
import type {SceneTemplate} from '../../../shared/sceneTemplates.ts';
import type {Storyboard} from '../../../shared/types.ts';
import {pendingTemplates, pendingUsed, rejectRequest, rejectRequestStart, sceneTemplateOf, usedTemplateIds, usesVideoStyle} from './sceneTemplateUse.ts';

const tpl = (id: string, status: SceneTemplate['status']): SceneTemplate => ({
  id, title: 'Mẫu ' + id, ideaTypes: [], useWhen: '', avoidWhen: '', needs: [], formats: ['doc'], seconds: [3, 7], layouts: [],
  status, origin: 'seed', reason: '', at: '', previews: [], lastUsed: null, usedBy: [],
});
const sb: Storyboard = {
  scenes: [
    {id: 's1', motion: [{component: 'Badge'}, {component: 'scene/Alpha', props: {layout: 'low'}}]},
    {id: 's2', motion: [{component: 'scene/Beta'}]},
    {id: 's3', say: 'chỉ có lời'},
  ],
  motion: [{component: 'scene/Gamma', props: {layout: 'band'}}],
};

describe('scene templates used by a storyboard', () => {
  it('reads the template and layout of a scene from its first scene/<Id> layer', () => {
    expect(sceneTemplateOf(sb.scenes[0])).toEqual({id: 'Alpha', layout: 'low'});
    expect(sceneTemplateOf(sb.scenes[1])).toEqual({id: 'Beta', layout: null});
    expect(sceneTemplateOf(sb.scenes[2])).toBeNull();
    expect(sceneTemplateOf(undefined)).toBeNull();
  });
  it('counts scene layers and the video-wide track, like tools/scenes.py', () => {
    expect([...usedTemplateIds(sb)].sort()).toEqual(['Alpha', 'Beta', 'Gamma']);
    expect(usedTemplateIds({scenes: []}).size).toBe(0);
  });
  it('lists only the pending ones the video uses', () => {
    const all = [tpl('Alpha', 'pending'), tpl('Beta', 'accepted'), tpl('Gamma', 'pending'), tpl('Delta', 'pending'), tpl('Omega', 'rejected')];
    expect(pendingUsed(sb, all).map((t) => t.id)).toEqual(['Alpha', 'Gamma']);
    expect(pendingUsed(sb, [])).toEqual([]);
  });
  it('waits for a newer list when the video uses a template the cached list does not hold', () => {
    const data = {templates: [tpl('Alpha', 'pending'), tpl('Beta', 'accepted')], styles: [], ideaTypes: []};
    expect(pendingTemplates(sb, {data, isError: false})).toEqual({state: 'loading', list: []});
    expect(pendingTemplates(sb, {data, isError: true}).state).toBe('failed');
    expect(pendingTemplates(sb, {data, isError: false, absent: new Set(['Gamma'])})).toEqual({state: 'ready', list: [data.templates[0]]});
    const all = {...data, templates: [...data.templates, tpl('Gamma', 'pending')]};
    expect(pendingTemplates(sb, {data: all, isError: false}).list.map((t) => t.id)).toEqual(['Alpha', 'Gamma']);
    expect(pendingTemplates({scenes: []}, {isError: false}).state).toBe('none');
  });
  it('offers the style control only where a style applies', () => {
    expect(usesVideoStyle(sb)).toBe(true);
    expect(usesVideoStyle({scenes: [], videoStyle: 'sang'})).toBe(true);
    expect(usesVideoStyle({scenes: [{id: 's1', motion: [{component: 'Badge'}]}]})).toBe(false);
  });
  it('writes the request with the template name, never its id', () => {
    expect(rejectRequest('Câu mở đầu', '')).toBe('Tôi đã loại mẫu cảnh "Câu mở đầu" khỏi thư viện. Hãy dựng lại cảnh này bằng một mẫu cảnh khác.');
    const withReason = rejectRequest('Câu mở đầu', ' chữ nhỏ ');
    expect(withReason).toContain('(lý do: chữ nhỏ)');
    expect(withReason.startsWith(rejectRequestStart('Câu mở đầu'))).toBe(true);
  });
});
