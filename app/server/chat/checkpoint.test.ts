import {mkdir, mkdtemp, readFile, rm, symlink, unlink, writeFile} from 'node:fs/promises';
import path from 'node:path';
import {afterEach, beforeEach, expect, it, vi} from 'vitest';
import {beginCheckpoint, finishCheckpoint, getCheckpoint, restoreCheckpoint} from './checkpoint.ts';

let root: string;
const chat = 'chat-1', slug = 'film';
const board = 'projects/film/storyboard.json', script = 'projects/film/script.json';
const scene = 'studio/src/videos/film/scenes/Intro.tsx';
const file = (name: string) => path.join(root, name);
const read = (name: string) => readFile(file(name), 'utf8');
async function put(name: string, text: string) {
  await mkdir(path.dirname(file(name)), {recursive: true});
  await writeFile(file(name), text);
}

beforeEach(async () => {
  root = await mkdtemp(path.resolve('.checkpoint-'));
  vi.stubEnv('REEL_ROOT', root);
  vi.stubEnv('REEL_CHAT_DIR', file('chats'));
  await put(board, '{"scenes":[]}\n');
});
afterEach(async () => {
  vi.unstubAllEnvs();
  await rm(root, {recursive: true, force: true});
});

it('records only this project’s source changes and keeps the original diff after later edits', async () => {
  await put(script, 'old');
  const id = await beginCheckpoint(chat, slug);
  await unlink(file(script));
  await put(board, 'new');
  await put(scene, 'export const Intro = 1;');
  for (const name of ['projects/other/script.json', 'projects/film/reel-v1.storyboard.json',
    'projects/film/project.json', 'projects/film/render-props.json', 'studio/src/videos/index.ts',
    'projects/film/preview/still.png', 'projects/film/reel-v1.mp4']) await put(name, 'ignored');
  expect(await finishCheckpoint(chat, slug, id)).toEqual([script, board, scene]);
  await put(board, 'later');
  expect((await getCheckpoint(chat, slug, id)).changes).toEqual([
    {path: script, before: 'old', after: null},
    {path: board, before: '{"scenes":[]}\n', after: 'new'},
    {path: scene, before: null, after: 'export const Intro = 1;'},
  ]);
});

it('undo handles creation, removal and empty files, preserving unrelated edits and a usable backup', async () => {
  await put(script, '');
  const id = await beginCheckpoint(chat, slug);
  await unlink(file(script));
  await put(scene, 'new');
  await finishCheckpoint(chat, slug, id);
  await put(board, 'unrelated edit');
  const result = await restoreCheckpoint(chat, slug, id, false);
  expect(result.files).toEqual([script, scene]);
  expect(await read(script)).toBe('');
  await expect(read(scene)).rejects.toMatchObject({code: 'ENOENT'});
  expect(await read(board)).toBe('unrelated edit');
  await restoreCheckpoint(chat, slug, result.backupId, false);
  expect(await read(scene)).toBe('new');
  await expect(read(script)).rejects.toMatchObject({code: 'ENOENT'});
});

it.each(['edited', 'missing', 'recreated'])('undo rejects a later change (%s) before touching any file', async state => {
  if (state === 'recreated') await put(scene, 'old');
  const id = await beginCheckpoint(chat, slug);
  await put(board, 'new');
  if (state === 'recreated') await unlink(file(scene));
  else await put(scene, 'created');
  await finishCheckpoint(chat, slug, id);
  if (state === 'missing') await unlink(file(scene));
  else await put(scene, 'later');
  await expect(restoreCheckpoint(chat, slug, id, false)).rejects.toMatchObject({status: 409});
  expect(await read(board)).toBe('new');
  if (state !== 'missing') expect(await read(scene)).toBe('later');
});

it('explicit rewind restores the whole source tree and can itself be undone', async () => {
  const id = await beginCheckpoint(chat, slug);
  await put(board, 'new');
  await finishCheckpoint(chat, slug, id);
  await put(board, 'later edit');
  await put(scene, 'later scene');
  await put('projects/film/reel-v2.mp4', 'render');
  const result = await restoreCheckpoint(chat, slug, id, true);
  expect(await read(board)).toBe('{"scenes":[]}\n');
  await expect(read(scene)).rejects.toMatchObject({code: 'ENOENT'});
  expect(await read('projects/film/reel-v2.mp4')).toBe('render');
  await restoreCheckpoint(chat, slug, result.backupId, false);
  expect(await read(board)).toBe('later edit');
  expect(await read(scene)).toBe('later scene');
});

it.each(['file', 'ancestor', 'history'])('never follows a symlink replacing a %s', async target => {
  await put(scene, 'old');
  const id = await beginCheckpoint(chat, slug);
  await unlink(file(scene));
  await put(board, 'new');
  await finishCheckpoint(chat, slug, id);
  await put('outside/scenes/Intro.tsx', 'private');
  if (target === 'file') await symlink(file('outside/scenes/Intro.tsx'), file(scene));
  if (target === 'ancestor') {
    await rm(file('studio/src/videos'), {recursive: true});
    await put('outside/film/scenes/Intro.tsx', 'private');
    await symlink(file('outside'), file('studio/src/videos'));
  }
  if (target === 'history') {
    await symlink(file('chats'), file('outside/history'));
    vi.stubEnv('REEL_CHAT_DIR', file('outside/history'));
    await expect(getCheckpoint(chat, slug, id)).rejects.toMatchObject({status: 409});
  }
  await expect(restoreCheckpoint(chat, slug, id, true)).rejects.toMatchObject({status: 409});
  expect(await read(board)).toBe('new');
  expect(await read('outside/scenes/Intro.tsx')).toBe('private');
  if (target === 'ancestor') expect(await read('outside/film/scenes/Intro.tsx')).toBe('private');
});

it('binds a completed checkpoint to the chat and project and rejects invalid or unfinished keys', async () => {
  await expect(beginCheckpoint('../chat', slug)).rejects.toMatchObject({status: 400});
  await expect(beginCheckpoint(chat, '../film')).rejects.toMatchObject({status: 400});
  const id = await beginCheckpoint(chat, slug);
  await expect(getCheckpoint(chat, slug, '../' + id)).rejects.toMatchObject({status: 400});
  await expect(restoreCheckpoint(chat, slug, id, true)).rejects.toMatchObject({status: 404});
  expect(await finishCheckpoint(chat, slug, id)).toEqual([]);
  await expect(finishCheckpoint(chat, slug, id)).rejects.toMatchObject({status: 409});
  await expect(getCheckpoint('other', slug, id)).rejects.toMatchObject({status: 404});
  await expect(getCheckpoint(chat, 'other', id)).rejects.toMatchObject({status: 404});
});

it('serializes two undo requests so exactly one succeeds and its backup remains valid', async () => {
  const id = await beginCheckpoint(chat, slug);
  await put(board, 'changed');
  await finishCheckpoint(chat, slug, id);
  const results = await Promise.allSettled([restoreCheckpoint(chat, slug, id, false), restoreCheckpoint(chat, slug, id, false)]);
  const successes = results.flatMap(r => r.status === 'fulfilled' ? [r.value] : []);
  expect(successes).toHaveLength(1);
  await restoreCheckpoint(chat, slug, successes[0].backupId, false);
  expect(await read(board)).toBe('changed');
});

it('checks all destinations first, including missing source folders replaced by files', async () => {
  await put(scene, 'old');
  const id = await beginCheckpoint(chat, slug);
  await put(board, 'new');
  await rm(file(path.dirname(scene)), {recursive: true});
  await finishCheckpoint(chat, slug, id);
  await put(path.dirname(scene), 'blocked');
  await expect(restoreCheckpoint(chat, slug, id, false)).rejects.toMatchObject({status: 409});
  expect(await read(board)).toBe('new');
});

it('refuses lossy source snapshots instead of restoring corrupted text', async () => {
  await writeFile(file(board), Buffer.from([0xc0, 0xff]));
  await expect(beginCheckpoint(chat, slug)).rejects.toMatchObject({status: 409});
});

it('rejects old snapshots after replacing a project under the same slug',async()=>{
  const key=await beginCheckpoint(chat,slug);
  await finishCheckpoint(chat,slug,key);
  await rm(file('projects/film'),{recursive:true});
  await put(board,'replacement');
  await expect(restoreCheckpoint(chat,slug,key,true)).rejects.toMatchObject({status:409});
  expect(await read(board)).toBe('replacement');
});
