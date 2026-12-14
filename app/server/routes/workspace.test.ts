import {mkdir, writeFile, rm, utimes} from 'node:fs/promises';
import path from 'node:path';
import {afterEach, beforeEach, expect, it, vi} from 'vitest';
import {makeTestRoot} from '../testRoot.ts';
import {setup} from './testApp.ts';
import {approveScript, WRITING_STAGE} from '../../e2e/scriptFixture.ts';
import {studioResponse, addSuggestions, readWorkspace, projectInstructions} from '../workspace.ts';
import {workflow, checkExport} from '../workflow.ts';
import type {Workspace} from '../../shared/workspace.ts';

let root: string, dir: string, req: ReturnType<typeof setup>['req'];
const url = '/api/projects/p1';
const post = (json: unknown) => req(url + '/workspace', {method: 'POST', json});
beforeEach(async () => {
  root = await makeTestRoot();
  vi.stubEnv('REEL_CHAT_DIR', path.join(root, 'chats'));
  dir = path.join(root, 'projects/p1');
  req = setup().req;
});
afterEach(async () => {
  vi.unstubAllEnvs();
  await rm(root, {recursive: true, force: true});
});

it('serializes independent notes, preserves time and stores only image references in project JSON', async () => {
  const image = 'data:image/jpeg;base64,' + Buffer.from([255, 216, 255, 217]).toString('base64');
  await Promise.all(
    [0, 1].map(async (at) =>
      expect((await post({action: 'note', note: {label: 'Cảnh', at, until: 2, text: 'Đổi màu', scene: 's1'}, image})).ok).toBe(
        true,
      ),
    ),
  );
  const state = await readWorkspace('p1');
  expect(state.notes.map((n) => n.at).sort()).toEqual([0, 1]);
  expect(JSON.stringify(state)).not.toContain('base64');
  const id = state.notes[0].id;
  const photo = url + '/workspace/images/' + id;
  expect((await req(photo)).headers.get('content-type')).toBe('image/jpeg');
  expect((await post({action: 'remove', id})).ok).toBe(true);
  expect((await req(photo)).status).toBe(404);
  expect((await post({action: 'note', note: {label: 'Cảnh', text: 'x', at: -1}})).status).toBe(400);
  expect((await post({action: 'media', id: 's1', name: '../config.json'})).status).toBe(400);
});

it('only approves the exact frame seen by the creator for the current script and style', async () => {
  approveScript(root, 'p1');
  const hash = (await (await req(url + '/script')).json()).check.hash;
  await post({action: 'preferences', reviewFrames: true});
  const frame = path.join(dir, 'preview/style.png');
  await mkdir(path.dirname(frame));
  await writeFile(frame, 'sample');
  const info = async () => (await (await req(url + '/style-frame')).json()).version;
  const version = await info();
  expect(version).toBeTruthy();
  const confirm = () => post({action: 'approveFrames', hash, version});
  expect((await workflow(dir)).canProduce).toBe(false);
  await expect(checkExport(dir, true)).rejects.toThrow(/khung hình/);
  expect((await post({action: 'approveFrames', hash, version: version - 1})).status).toBe(409);
  expect((await confirm()).ok).toBe(true);
  expect((await workflow(dir)).canProduce).toBe(true);
  await post({action: 'preferences', style: 'Màu ấm'});
  expect(await info()).toBeNull();
  expect((await confirm()).status).toBe(409);
  await utimes(frame, new Date(), new Date());
  expect((await post({action: 'approveFrames', hash: 'old', version: await info()})).status).toBe(409);
  await post({action: 'preferences', reviewFrames: false, paused: true});
  await expect(checkExport(dir, true)).rejects.toThrow(/tạm dừng/);
});

it('keeps proposals separate from content and gates production until every decision is answered', async () => {
  approveScript(root, 'p1');
  const original = WRITING_STAGE.beats[0].text;
  const proposals = [{item: 'hook', target: 'beats', original, options: ['Phương án A', 'Phương án B']}];
  const data = {proposals, decisions: [{title: 'Giọng đọc', options: ['A', 'B']}, {title: 'Nhạc nền'}]};
  const result = studioResponse('Xem kịch bản.\n```studio\n' + JSON.stringify(data) + '\n```');
  expect(result?.summary).toBe('Xem kịch bản.');
  expect(studioResponse('```studio\nbroken\n```')).toBeUndefined();
  await addSuggestions('p1', 'codex', result!.data);
  const {workspace: state, accepted} = await addSuggestions('p1', 'claude', {
    proposals: [{...proposals[0], original: 'outdated'}],
  });
  expect(accepted).toBe(false);
  expect(state.proposals).toMatchObject([{original, engine: 'codex'}]);
  const answer = async (i: number) => await post({action: 'answers', answers: {[state.decisions[i].id]: 'A'}});
  expect(((await (await answer(0)).json()) as Workspace).decisions).toHaveLength(1);
  expect((await answer(0)).status).toBe(409);
  expect((await workflow(dir)).canProduce).toBe(false);
  expect((await answer(1)).ok).toBe(true);
  expect((await workflow(dir)).canProduce).toBe(true);
  const script = await (await req(url + '/script')).json();
  expect(script.script.beats[0].text).toBe(original);
  const save = () =>
    req(url + '/script/edit', {
      method: 'POST',
      json: {target: 'beats', id: 'hook', field: 'text', value: 'Phương án A', rev: script.rev},
    });
  const edited = await (await save()).json();
  expect(edited.script.beats[0].text).toBe('Phương án A');
  expect(edited.check.approved).toBe(false);
  expect((await save()).status).toBe(409);
  expect((await workflow(dir)).canProduce).toBe(false);
});

it('only sends picks for unbuilt scenes to both assistants', async () => {
  await writeFile(path.join(dir, 'workspace.json'), JSON.stringify({picks: {hook: 'obsolete.jpg', next: 'next.jpg'}}));
  await writeFile(path.join(dir, 'storyboard.json'), JSON.stringify({scenes: [{id: 'hook', media: [{src: 'chosen.jpg'}]}]}));
  const text = await projectInstructions('p1');
  expect(text).toContain('next.jpg');
  expect(text).not.toContain('obsolete.jpg');
});

it('teaches research requests in Claude chats and tells Codex chats to switch to Claude', async () => {
  expect(await projectInstructions('p1', 'claude')).toContain('"research":{"topic"');
  const codex = await projectInstructions('p1', 'codex');
  expect(codex).not.toContain('"research"');
  expect(codex).toContain('switch to a Claude chat');
});
