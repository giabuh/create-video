import {mkdir, readFile, readdir, rm, stat, writeFile} from 'node:fs/promises';
import path from 'node:path';
import {afterEach, beforeEach, expect, it, vi} from 'vitest';
import type {HistoryDetail, HistoryPoint, HistoryUsage} from '../../shared/history.ts';
import {beginCheckpoint, finishCheckpoint, getCheckpoint, recordEdit} from '../chat/checkpoint.ts';
import {identity} from '../chat/historySources.ts';
import {makeTestRoot} from '../testRoot.ts';
import {setup} from './testApp.ts';

let root: string, file: string, req: ReturnType<typeof setup>['req'];
const url = '/api/projects/p1/history';
const board = (duration: number, caption = 'Bài học') => ({scenes: [{id: 's1', duration, caption}]});
const write = (duration: number, caption?: string) => writeFile(file, JSON.stringify(board(duration, caption)));
const read = async () => JSON.parse(await readFile(file, 'utf8'));
const points = async (): Promise<HistoryPoint[]> => (await req(url)).json();
const detail = async (id: string, side = 'after'): Promise<HistoryDetail> => (await req(url + '/' + id + '?side=' + side)).json();
const post = (route: string, json: unknown = {}) => req(url + route, {method: 'POST', json});
const restore = async (id: string, selected: string[]) => post('/' + id + '/restore', {selected, side: 'after'});
const edit = (n: number, approved?: boolean) => recordEdit('p1', {label: 'Sửa ' + n, approved}, () => write(n));

beforeEach(async () => {
  root = await makeTestRoot();
  await mkdir(path.join(root, 'samples'), {recursive: true});
  vi.stubEnv('REEL_CHAT_DIR', path.join(root, 'chats'));
  file = path.join(root, 'projects/p1/storyboard.json');
  await write(1);
  req = setup().req;
});
afterEach(async () => {
  vi.unstubAllEnvs();
  await rm(root, {recursive: true, force: true});
});

it('retains 100 ordinary edits plus approved and pinned points and restores each across restarts', async () => {
  await writeFile(path.join(root, 'projects/p1/notes.md'), 'nội dung chung'.repeat(2000));
  await writeFile(path.join(root, 'projects/p1/reel-v1.mp4'), Buffer.alloc(2_000_000));
  await edit(2, true);
  await edit(3);
  const [pinned, approved] = await points();
  expect((await post('/' + pinned.id + '/pin', {pinned: true})).status).toBe(204);
  for (let n = 4; n <= 107; n++) await edit(n);
  req = setup().req;
  const rows = await points();
  expect(rows).toHaveLength(102);
  expect(rows.at(-1)).toMatchObject({approved: true, id: approved.id});
  expect(rows.at(-2)).toMatchObject({pinned: true, id: pinned.id});
  expect(rows[99]).toMatchObject({label: 'Sửa 8'});
  const [usage]: HistoryUsage[] = await (await req('/api/history/usage')).json();
  expect(usage).toMatchObject({ordinary: 100, protected: 2});
  const dir = path.join(root, 'chats/history/p1');
  const bytes = await Promise.all((await readdir(dir)).map(async name => (await stat(path.join(dir, name))).size));
  const total = bytes.reduce((sum, n) => sum + n, 0);
  expect(usage.indexBytes + usage.ordinaryBytes + usage.protectedBytes).toBe(total);
  expect(total).toBeLessThan(500_000);
  expect(bytes.length).toBe(106); // one index, one shared text, 101 ordinary and 3 protected source versions
  for (const [entry, duration] of [[rows[99], 8], [pinned, 3], [approved, 2]] as const) {
    const {parts} = await detail(entry.id);
    expect((await restore(entry.id, parts.map(p => p.id))).status).toBe(200);
    expect(await read()).toEqual(board(duration));
  }
  expect((await post('/compact', {keep: 0})).status).toBe(400);
  expect((await post('/compact', {keep: 10})).status).toBe(204);
  expect(await points()).toHaveLength(12);
  expect((await detail(pinned.id)).parts).toHaveLength(1);
  expect((await detail(approved.id)).parts).toHaveLength(0);
}, 20_000);

it('coalesces only successive typing in one field, preserves both sides and rejects stale saves', async () => {
  const save = async (caption: string, baseMtime?: number) => req('/api/projects/p1/storyboard', {
    method: 'PUT', json: {storyboard: board(1, caption), baseMtime: baseMtime ?? Math.floor((await stat(file)).mtimeMs)},
  });
  expect((await save('Bài 1')).status).toBe(200);
  expect((await save('Bài 12')).status).toBe(200);
  expect((await save('Bài 123', 1)).status).toBe(409);
  const list = await points();
  expect(list).toHaveLength(1);
  expect((await detail(list[0].id, 'before')).parts[0]).toMatchObject({current: '"Bài 12"', saved: '"Bài học"'});
  expect((await post('')).status).toBe(204);
  expect((await save('Bài 1234')).status).toBe(200);
  expect(await points()).toHaveLength(3);
});

it('combines assistants across conversations, allows disjoint edits, rejects stale parts atomically', async () => {
  for (const [actor, duration] of [['claude', 2], ['codex', 3]] as const) {
    const key = await beginCheckpoint(actor, 'p1');
    await write(duration, actor);
    await writeFile(path.join(root, 'projects/p1/notes.md'), actor);
    await finishCheckpoint(actor, 'p1', key, actor);
  }
  const list = await points();
  expect(list.map(row => row.actor)).toEqual(['codex', 'claude']);
  const id = list[1].id;
  const {parts} = await detail(id);
  expect(parts).toHaveLength(3);
  await write(4, 'codex');
  expect((await restore(id, parts.map(p => p.id))).status).toBe(409);
  expect(await read()).toEqual(board(4, 'codex'));
  expect((await restore(id, [parts.find(p => p.label.includes('Phụ đề'))!.id])).status).toBe(200);
  expect(await read()).toEqual(board(4, 'claude'));
  expect(await readFile(path.join(root, 'projects/p1/notes.md'), 'utf8')).toBe('codex');
  expect((await points())[0].label).toBe('Khôi phục');
});

it('warns before deleting referenced media and reports missing originals in the comparison', async () => {
  await writeFile(path.join(root, 'library/a.jpg'), 'original');
  await writeFile(file, JSON.stringify({scenes: [{id: 's1', media: [{src: 'a.jpg'}]}]}));
  await edit(2);
  const pathToMedia = '/api/library/a.jpg';
  const result = await req(pathToMedia, {method: 'DELETE'});
  expect(result.status).toBe(409);
  expect((await result.json()).details).toEqual(['p1']);
  expect(await (await req('/api/history/references/a.jpg')).json()).toEqual(['p1']);
  expect((await req(pathToMedia + '?history=p1', {method: 'DELETE'})).status).toBe(204);
  expect((await detail((await points())[0].id, 'before')).missing).toEqual(['a.jpg']);
});

it('imports legacy snapshots once and keeps the original chat review usable', async () => {
  const origin = path.join(root, 'chats/checkpoints/old-chat/old-turn');
  await mkdir(origin, {recursive: true});
  await writeFile(path.join(root, 'chats/index.json'), JSON.stringify([{id: 'old-chat', slug: 'p1', engine: 'codex'}]));
  for (const side of ['before', 'after']) {
    await writeFile(path.join(origin, side + '.json'), JSON.stringify({
      slug: 'p1', projectId: await identity('p1'), sources: {'projects/p1/storyboard.json': side},
    }));
  }
  expect((await points())[0]).toMatchObject({actor: 'codex', id: 'old-turn'});
  expect((await getCheckpoint('old-chat', 'p1', 'old-turn')).changes[0]).toMatchObject({before: 'before', after: 'after'});
  await expect(stat(origin)).rejects.toMatchObject({code: 'ENOENT'});
  expect(await points()).toHaveLength(1);
});

it('restores a single line without carrying approval over to a mixed script', async () => {
  const script = path.join(root, 'projects/p1/script.json');
  const version = (line: string) => ({
    status: 'approved', approved: {hash: line}, review: {hash: line},
    beats: [{id: 'a', text: line}, {id: 'b', text: line}],
  });
  await writeFile(script, JSON.stringify(version('one')));
  await post('');
  const {id} = (await points())[0];
  await writeFile(script, JSON.stringify(version('two')));
  const {parts} = await detail(id);
  expect(parts.map(p => p.label)).toEqual(['Câu a · Lời thoại', 'Câu b · Lời thoại']);
  expect((await restore(id, [parts[0].id])).status).toBe(200);
  expect(JSON.parse(await readFile(script, 'utf8'))).toEqual({
    status: 'writing', beats: [{id: 'a', text: 'one'}, {id: 'b', text: 'two'}],
  });
  const remaining = await detail(id);
  expect((await restore(id, remaining.parts.map(p => p.id))).status).toBe(200);
  expect(JSON.parse(await readFile(script, 'utf8'))).toEqual(version('one'));
});
