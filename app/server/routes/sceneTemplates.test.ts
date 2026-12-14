import {mkdir, readFile, writeFile} from 'node:fs/promises';
import path from 'node:path';
import {afterEach, describe, expect, it, vi} from 'vitest';
import type {RecipeLikes, SceneTemplate, SceneTemplatesResponse} from '../../shared/sceneTemplates.ts';
import {recipes} from '../../shared/recipes.ts';
import {makeTestRoot} from '../testRoot.ts';
import {setup} from './testApp.ts';

// Every fixture lives in the temp root: no real scene template, style or sample clip is read.
const IDEAS = [{id: 'opening', title: 'Mở đầu', hint: 'Câu mở'}, {id: 'steps', title: 'Các bước', hint: 'Từng bước'}];
const STYLES = [{id: 'giay', title: 'Giấy', description: 'Nền sáng', defaultFor: ['ad']}, {id: 'dem', title: 'Đêm', description: 'Nền tối', defaultFor: []}];
const meta = (id: string, idea = 'opening') => ({
  id, title: `Mẫu ${id}`, ideaTypes: [idea], useWhen: 'Một câu ngắn.', avoidWhen: 'Câu dài.', needs: ['none'], formats: ['doc'], seconds: [3, 6],
  layouts: [{id: 'top', title: 'Chữ ở trên'}, {id: 'low', title: 'Chữ ở dưới'}], example: {layout: 'top', text: 'Ví dụ'},
});
const put = async (root: string, file: string, body: unknown) => {
  await mkdir(path.dirname(path.join(root, file)), {recursive: true});
  await writeFile(path.join(root, file), typeof body === 'string' ? body : JSON.stringify(body));
};
async function library(ids: string[] = ['Alpha', 'Beta']): Promise<string> {
  const root = await makeTestRoot();
  await put(root, 'studio/src/scenes/idea-types.json', IDEAS);
  await put(root, 'studio/src/styles/styles.json', STYLES);
  for (const id of ids) {
    await put(root, `studio/src/scenes/${id}/meta.json`, meta(id, id === 'Beta' ? 'steps' : 'opening'));
    await put(root, `studio/src/scenes/${id}/index.tsx`, 'export default null;\n');
  }
  return root;
}
const clip = (template: string, layout: string, style: string) =>
  ({group: 'scene', name: `${template}~${layout}~${style}`, template, layout, style, title: 't', description: 'd', file: `scene/${template}~${layout}~${style}.mp4`});
const state = async (root: string) => JSON.parse(await readFile(path.join(root, 'scene-library.json'), 'utf8')) as {templates: Record<string, {status: string; reason: string}>; likedRecipes: string[]};
const get = async () => await (await setup().req('/api/scene-templates')).json() as SceneTemplatesResponse;
const logged = () => vi.spyOn(console, 'error').mockImplementation(() => {});
afterEach(() => { vi.restoreAllMocks(); });
const post = (p: string, json?: unknown) => setup().req(`/api/scene-templates/${p}`, {method: 'POST', ...(json !== undefined && {json})});

describe('GET /api/scene-templates', () => {
  it('lists templates with state, previews and usage, plus styles and idea types', async () => {
    const root = await library();
    await put(root, 'samples/index.json', {items: [
      {group: 'transition', name: 'cube', title: 'c', description: 'd', file: 'transition/cube.mp4'},
      clip('Alpha', 'top', 'giay'), clip('Alpha', 'low', 'dem'), clip('Beta', 'top', 'giay'),
    ]});
    await put(root, 'samples/scene/Alpha~top~giay.mp4', 'x');
    await put(root, 'samples/scene/Alpha~low~dem.mp4', 'x');
    // Beta's clip is in the index but not on disk
    await put(root, 'projects/p1/storyboard.json', {scenes: [{id: 's1', duration: 2, motion: [{component: 'scene/Alpha', props: {layout: 'top'}}]}]});
    const r = await get();
    expect(r.styles).toEqual(STYLES);
    expect(r.ideaTypes).toEqual(IDEAS);
    expect(r.templates.map(t => t.id)).toEqual(['Alpha', 'Beta']);
    const [a, b] = r.templates;
    expect(a).toMatchObject({title: 'Mẫu Alpha', ideaTypes: ['opening'], status: 'pending', origin: 'seed', reason: '', lastUsed: 'p1', usedBy: ['p1'], seconds: [3, 6]});
    expect(a.layouts).toHaveLength(2);
    expect(a.previews).toEqual([
      {layout: 'low', style: 'dem', file: 'scene/Alpha~low~dem.mp4'},
      {layout: 'top', style: 'giay', file: 'scene/Alpha~top~giay.mp4'},
    ]);
    expect(a).not.toHaveProperty('example');
    expect(b).toMatchObject({previews: [], lastUsed: null, usedBy: []});
  });
  it('an empty library and no samples index give empty lists', async () => {
    await library([]);
    expect((await get()).templates).toEqual([]);
    const root = await library(['Alpha']);
    expect((await get()).templates[0].previews).toEqual([]);
    await put(root, 'samples/index.json', '{nope');
    expect((await get()).templates[0].previews).toEqual([]);
  });
  it('a broken template folder is a 500 with the tool\'s message, not an empty library', async () => {
    const root = await library(['Alpha']);
    await put(root, 'studio/src/scenes/Alpha/meta.json', '{nope');
    const log = logged();
    const r = await setup().req('/api/scene-templates');
    expect(r.status).toBe(500);
    // the creator gets a fixed line; the tool's text (folder and file names) goes to the server log
    expect(await r.json()).toEqual({error: 'Thư viện mẫu cảnh đang gặp lỗi nên chưa mở được.'});
    expect(log.mock.calls.flat().join(' ')).toContain('Alpha');
  });
});

describe('GET /api/scene-templates/pending-count', () => {
  const count = async () => {
    const r = await setup().req('/api/scene-templates/pending-count');
    return {status: r.status, body: await r.json() as {pending?: number}};
  };
  it('counts what the list shows as pending, without re-reading the library while nothing changed', async () => {
    const root = await library(['Alpha', 'Beta', 'Gamma']);
    await put(root, 'scene-library.json', {templates: {Gamma: {status: 'rejected'}}, likedRecipes: []});
    expect(await count()).toEqual({status: 200, body: {pending: 2}});
    // a broken meta.json would fail a fresh read: the answer still comes from the last list
    await put(root, 'studio/src/scenes/Beta/meta.json', '{nope');
    expect(await count()).toEqual({status: 200, body: {pending: 2}});
    await put(root, 'studio/src/scenes/Beta/meta.json', meta('Beta', 'steps'));
    // a decision (or any other writer of scene-library.json) is seen at once
    expect((await post('Alpha/accept')).status).toBe(200);
    expect(await count()).toEqual({status: 200, body: {pending: 1}});
    await put(root, 'scene-library.json', {templates: {}, likedRecipes: []}); // e.g. the CLI or the export hook
    expect(await count()).toEqual({status: 200, body: {pending: 3}});
  });
  it('a new template folder is counted; a broken library is a 500', async () => {
    const root = await library(['Alpha']);
    expect((await count()).body).toEqual({pending: 1});
    await put(root, 'studio/src/scenes/Beta/meta.json', meta('Beta'));
    await put(root, 'studio/src/scenes/Beta/index.tsx', 'export default null;\n');
    expect((await count()).body).toEqual({pending: 2});
    await put(root, 'studio/src/scenes/Broken/meta.json', '{nope');
    logged();
    expect((await count()).status).toBe(500);
  });
});

describe('POST /api/scene-templates/:id/accept|reject|restore', () => {
  it('runs the decision through the tool and returns the updated template', async () => {
    const root = await library();
    await put(root, 'samples/index.json', {items: [clip('Alpha', 'top', 'giay')]});
    await put(root, 'samples/scene/Alpha~top~giay.mp4', 'x');
    let r = await post('Alpha/accept');
    expect(r.status).toBe(200);
    let t = await r.json() as SceneTemplate;
    expect(t).toMatchObject({id: 'Alpha', title: 'Mẫu Alpha', status: 'accepted', usedBy: []});
    expect(t.previews).toHaveLength(1);
    expect((await state(root)).templates.Alpha.status).toBe('accepted');

    r = await post('Alpha/reject', {reason: '  --chữ quá nhỏ\nkhó đọc  '});
    t = await r.json() as SceneTemplate;
    expect(t).toMatchObject({status: 'rejected', reason: '--chữ quá nhỏ khó đọc'});
    expect((await state(root)).templates.Alpha.reason).toBe('--chữ quá nhỏ khó đọc');

    t = await (await post('Alpha/restore')).json() as SceneTemplate;
    expect(t).toMatchObject({status: 'pending', reason: ''});
    expect((await state(root)).templates).not.toHaveProperty('Beta'); // untouched templates get no entry
  });
  it('reject needs no body and no reason', async () => {
    const root = await library();
    for (const r of [await post('Alpha/reject'), await post('Beta/reject', {})]) expect(r.status).toBe(200);
    expect((await state(root)).templates).toMatchObject({Alpha: {status: 'rejected', reason: ''}, Beta: {status: 'rejected', reason: ''}});
    expect((await post('Alpha/reject', {reason: 5})).status).toBe(400);
  });
  it('a decision the tool refuses changes nothing and carries its message', async () => {
    const root = await library();
    await post('Alpha/accept');
    const before = await readFile(path.join(root, 'scene-library.json'), 'utf8');
    const log = logged();
    const refused = await post('Alpha/restore'); // only a rejected template can be restored
    expect(refused.status).toBe(409);
    expect(await refused.json()).toEqual({error: 'Chưa lưu được thay đổi cho mẫu cảnh này.'});
    expect(log.mock.calls.flat().join(' ')).toContain('Alpha');
    const unknown = await post('Nope/accept');
    expect(unknown.status).toBe(409);
    expect(JSON.stringify(await unknown.json())).not.toMatch(/Nope|studio|scene-library/);
    for (const bad of ['alpha', '-x', 'A.b', 'A%20--root']) expect((await post(`${bad}/accept`)).status).toBe(400);
    expect(await readFile(path.join(root, 'scene-library.json'), 'utf8')).toBe(before);
  });
  it('a corrupt state file fails the decision and is left as it is', async () => {
    const root = await library();
    await put(root, 'scene-library.json', '{nope');
    const log = logged();
    const r = await post('Alpha/accept');
    expect(r.status).toBe(409);
    expect(await r.json()).toEqual({error: 'Chưa lưu được thay đổi cho mẫu cảnh này.'});
    expect(log).toHaveBeenCalled();
    expect(await readFile(path.join(root, 'scene-library.json'), 'utf8')).toBe('{nope');
  });
});

describe('recipe likes', () => {
  const [one, two] = recipes.map(r => r.id);
  const like = (id: string, json: unknown) => setup().req(`/api/recipes/likes/${id}`, {method: 'PUT', json});
  it('starts empty, likes and unlikes through the tool', async () => {
    const root = await library([]);
    expect(await (await setup().req('/api/recipes/likes')).json()).toEqual({liked: []});
    expect(await (await like(one, {liked: true})).json()).toEqual({liked: [one]});
    expect(await (await like(two, {liked: true})).json() as RecipeLikes).toEqual({liked: [one, two]});
    expect(await (await like(one, {liked: true})).json()).toEqual({liked: [one, two]}); // idempotent
    expect(await (await like(one, {liked: false})).json()).toEqual({liked: [two]});
    expect((await state(root)).likedRecipes).toEqual([two]);
    expect(await (await setup().req('/api/recipes/likes')).json()).toEqual({liked: [two]});
  });
  it('stays readable when a scene template is broken; rejects unknown recipes and bad bodies', async () => {
    const root = await library(['Alpha']);
    await like(one, {liked: true});
    await put(root, 'studio/src/scenes/Alpha/meta.json', '{nope');
    expect(await (await setup().req('/api/recipes/likes')).json()).toEqual({liked: [one]});
    expect((await like('no-such-recipe', {liked: true})).status).toBe(404);
    expect((await like(one, {liked: 'yes'})).status).toBe(400);
    expect((await state(root)).likedRecipes).toEqual([one]);
  });
});
