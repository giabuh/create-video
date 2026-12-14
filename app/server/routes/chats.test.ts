import {repoRoot} from '../paths.ts';
import {mkdir, readFile, readdir, writeFile} from 'node:fs/promises';
import path from 'node:path';
import {beforeEach, describe, expect, it} from 'vitest';
import type {ChatDetail, ChatMeta, ServerEvent} from '../../shared/types.ts';
import {IMAGE_NAME_RE, MAX_IMAGE_BYTES, imageDir} from '../chat/images.ts';
import {chatDir, updateIndex} from '../chat/store.ts';
import {codexResearch} from '../chat/provider.ts';
import {makeTestRoot} from '../testRoot.ts';
import {makeClaudeHome} from '../chat/testHome.ts';
import {setup} from './testApp.ts';
import {readWorkspace} from '../workspace.ts';

const FAKE = path.join(import.meta.dirname, '../chat/fake-claude.mjs');

beforeEach(async () => {
  await makeTestRoot(); // chat dir = <temp root>/app/.data/chats
  delete process.env.REEL_CHAT_DIR;
  process.env.REEL_CLAUDE_BIN = FAKE;
  process.env.REEL_CODEX_BIN = path.join(import.meta.dirname, '../chat/fake-codex.mjs');
  process.env.REEL_CLAUDE_HOME = await makeClaudeHome();
});

async function newChat(req: ReturnType<typeof setup>['req']): Promise<ChatMeta> {
  const r = await req('/api/chats', {method: 'POST', json: {slug: 'p1'}});
  expect(r.status).toBe(201);
  return r.json();
}
const send = (req: ReturnType<typeof setup>['req'], id: string, text: string, account = 'claude') =>
  req(`/api/chats/${id}/messages`, {method: 'POST', json: {text, account, screen: '/p/p1', slug: 'p1'}});

describe('chat routes', () => {
  it('accounts come from the claude home', async () => {
    const {req} = setup();
    expect((await (await req('/api/chat/accounts')).json()).map((a: {name: string}) => a.name)).toEqual([
      'claude',
      'claude2',
      'claude10',
      'codex',
    ]);
  });

  it('two turns: new then resume, persisted without deltas, title set, busy events', async () => {
    const {req, chat, bus} = setup();
    const seen: ServerEvent[] = [];
    bus.subscribe(e => seen.push(e));
    const c = await newChat(req);
    expect((await send(req, c.id, 'Làm video IELTS')).status).toBe(202);
    await chat.idle();
    expect((await send(req, c.id, 'tiếp', 'claude2')).status).toBe(202);
    await chat.idle();
    const d: ChatDetail = await (await req(`/api/chats/${c.id}`)).json();
    const texts = d.events.filter(e => e.kind === 'text').map(e => (e as {text: string}).text);
    expect(texts[0]).toMatch(/^acc=default mode=new sys=yes/);
    expect(texts[1]).toMatch(/^acc=\.claude-acc2 mode=resume/);
    expect(d.events.some(e => e.kind === 'delta')).toBe(false);
    expect(d.events.filter(e => e.kind === 'done')).toHaveLength(2);
    expect(d.chat).toMatchObject({title: 'Làm video IELTS', account: 'claude2', started: true, slug: 'p1'});
    expect(seen.some(e => e.type === 'chat' && e.event.kind === 'delta')).toBe(true);
    expect(seen.flatMap(e => e.type === 'chat' && e.event.kind !== 'delta' && e.event.kind !== 'output' ? [e.index] : []))
      .toEqual(d.events.map((_, i) => i));
    expect(seen.filter(e => e.type === 'chatBusy').map(e => (e as {chatId: string | null}).chatId)).toEqual([
      c.id,
      c.id,
      null,
      c.id,
      c.id,
      null,
    ]);
  });

  it('409 while busy, stop → Đã dừng', async () => {
    const {req, chat} = setup();
    const a = await newChat(req),
      b = await newChat(req);
    expect((await send(req, a.id, 'SLOW')).status).toBe(202);
    expect((await send(req, b.id, 'hi')).status).toBe(409);
    expect((await req(`/api/chats/${b.id}/stop`, {method: 'POST'})).status).toBe(409);
    expect((await req(`/api/chats/${a.id}/stop`, {method: 'POST'})).status).toBe(204);
    await chat.idle();
    const d: ChatDetail = await (await req(`/api/chats/${a.id}`)).json();
    expect(d.events.at(-1)).toEqual({kind: 'error', message: 'Đã dừng'});
    expect(chat.busy()).toBeNull();
  });

  it('limit error is persisted with the account, accounts report the limit', async () => {
    const {req, chat} = setup();
    const c = await newChat(req);
    await send(req, c.id, 'LIMIT');
    await chat.idle();
    const d: ChatDetail = await (await req(`/api/chats/${c.id}`)).json();
    expect(d.events.at(-1)).toMatchObject({kind: 'error', limit: {account: 'claude', resetsAt: 1795514400}});
    const accs = await (await req('/api/chat/accounts')).json();
    expect(accs[0].limit.status).toBe('rejected');
  });

  it('hostile screen (NUL, newline) is neutralised: 202 and the turn ends normally', async () => {
    const {req, chat} = setup();
    const c = await newChat(req);
    const r = await req(`/api/chats/${c.id}/messages`, {
      method: 'POST',
      json: {text: 'hi', account: 'claude', screen: '/a\u0000b\n"x', slug: null},
    });
    expect(r.status).toBe(202);
    await chat.idle();
    const d: ChatDetail = await (await req(`/api/chats/${c.id}`)).json();
    expect(d.events.at(-1)?.kind).toBe('done');
  });

  it('model and effort are passed as flags and remembered on the chat', async () => {
    const {req, chat} = setup();
    const c = await newChat(req);
    expect(
      (
        await req(`/api/chats/${c.id}/messages`, {
          method: 'POST',
          json: {text: 'hi', account: 'claude', model: 'haiku', effort: 'low', screen: '/', slug: null},
        })
      ).status,
    ).toBe(202);
    await chat.idle();
    const d: ChatDetail = await (await req(`/api/chats/${c.id}`)).json();
    expect(d.events.find(e => e.kind === 'text')).toMatchObject({text: expect.stringMatching(/ model=haiku effort=low /)});
    expect(d.chat).toMatchObject({model: 'haiku', effort: 'low'});
  });

  it('validation', async () => {
    const {req} = setup();
    const c = await newChat(req);
    expect((await send(req, c.id, '   ')).status).toBe(400);
    expect((await send(req, c.id, 'x'.repeat(20_001))).status).toBe(400);
    expect((await send(req, c.id, 'hi', 'claude3')).status).toBe(400); // no credentials → not an account
    expect((await req(`/api/chats/${c.id}/messages`, {method: 'POST', json: {text: 'hi', account: 'claude', slug: '../x'}})).status).toBe(
      400,
    );
    expect(
      (await req(`/api/chats/${c.id}/messages`, {method: 'POST', json: {text: 'hi', account: 'claude', model: 'gpt; rm'}})).status,
    ).toBe(400);
    expect(
      (await req(`/api/chats/${c.id}/messages`, {method: 'POST', json: {text: 'hi', account: 'claude', effort: 'ultra'}})).status,
    ).toBe(400);
    expect((await req('/api/chats', {method: 'POST', json: {slug: '../x'}})).status).toBe(400);
    expect((await req('/api/chats/not-a-uuid')).status).toBe(404);
    expect((await req('/api/chats/00000000-0000-4000-8000-000000000000')).status).toBe(404);
    expect((await send(req, '00000000-0000-4000-8000-000000000000', 'hi')).status).toBe(404);
  });

  it('codex chat: engine on create, account must match, second turn resumes the stored thread', async () => {
    const {req, chat} = setup();
    const r = await req('/api/chats', {method: 'POST', json: {slug: 'p1', engine: 'codex'}});
    expect(r.status).toBe(201);
    const c: ChatMeta = await r.json();
    expect(c).toMatchObject({engine: 'codex', account: 'codex', threadId: null});
    expect((await send(req, c.id, 'hi', 'claude')).status).toBe(400);
    expect((await send(req, c.id, 'hi', 'codex')).status).toBe(202);
    await chat.idle();
    const d1: ChatDetail = await (await req(`/api/chats/${c.id}`)).json();
    expect(d1.chat.threadId).toMatch(/^[0-9a-f-]{36}$/);
    expect(d1.events.map(e => e.kind)).toEqual(['user', 'tool', 'text', 'checkpoint', 'done']);
    expect((await send(req, c.id, 'again', 'codex')).status).toBe(202);
    await chat.idle();
    const d2: ChatDetail = await (await req(`/api/chats/${c.id}`)).json();
    expect(d2.events.filter(e => e.kind === 'text').at(-1)).toEqual({
      kind: 'text',
      text: `engine=codex mode=resume thread=${d1.chat.threadId} dev=yes prompt=again`,
    });
  });

  it('codex: model list from models_cache.json, -m and reasoning effort passed, effort checked against the model', async () => {
    const {req, chat} = setup();
    const models = await (await req('/api/chat/models')).json();
    expect(models.codex).toEqual([
      {value: 'gpt-a', efforts: ['low', 'ultra']},
      {value: 'gpt-b', efforts: ['low', 'max']},
    ]);
    expect(models.claude.map((m: {value: string}) => m.value)).toEqual(['opus', 'sonnet', 'haiku']);
    const c: ChatMeta = await (await req('/api/chats', {method: 'POST', json: {engine: 'codex'}})).json();
    const post = (json: object) => req(`/api/chats/${c.id}/messages`, {method: 'POST', json: {text: 'hi', account: 'codex', ...json}});
    expect((await post({model: 'gpt-hidden'})).status).toBe(400);
    expect((await post({model: 'gpt-b', effort: 'ultra'})).status).toBe(400); // gpt-b has no ultra
    expect((await post({effort: 'ultra'})).status).toBe(400); // default model: only efforts every model has
    expect((await post({model: 'opus'})).status).toBe(400); // claude model on a codex chat
    expect((await post({model: 'gpt-a', effort: 'ultra'})).status).toBe(202);
    await chat.idle();
    const d: ChatDetail = await (await req(`/api/chats/${c.id}`)).json();
    expect(d.events.find(e => e.kind === 'text')).toMatchObject({text: expect.stringMatching(/ -m=gpt-a -c="ultra" /)});
    expect(d.chat).toMatchObject({model: 'gpt-a', effort: 'ultra'});
  });

  it('claude account cannot be used on a codex chat and vice versa; bad engine → 400', async () => {
    const {req} = setup();
    expect((await req('/api/chats', {method: 'POST', json: {engine: 'gpt'}})).status).toBe(400);
    const c = await newChat(req); // claude chat
    expect(c.engine).toBe('claude');
    expect((await send(req, c.id, 'hi', 'codex')).status).toBe(400);
  });
});

const PNG = Uint8Array.from(
  Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64'),
) as Uint8Array<ArrayBuffer>;
const upload = (req: ReturnType<typeof setup>['req'], id: string, file: string, body: Uint8Array<ArrayBuffer> = PNG) =>
  req(`/api/chats/${id}/images/${encodeURIComponent(file)}`, {method: 'PUT', body, headers: {'content-type': 'application/octet-stream'}});
const sendRaw = (req: ReturnType<typeof setup>['req'], id: string, body: object) =>
  req(`/api/chats/${id}/messages`, {method: 'POST', json: {account: 'claude', screen: '/p/p1', slug: 'p1', ...body}});

describe('chat images', () => {
  it('upload then serve', async () => {
    const {req} = setup();
    const c = await newChat(req);
    const r = await upload(req, c.id, 'shot.png');
    expect(r.status).toBe(201);
    const {name} = await r.json();
    expect(name).toMatch(IMAGE_NAME_RE);
    expect(name.endsWith('.png')).toBe(true);
    const g = await req(`/api/chats/${c.id}/images/${name}`);
    expect(g.status).toBe(200);
    expect(g.headers.get('content-type')).toBe('image/png');
    expect(g.headers.get('x-content-type-options')).toBe('nosniff');
    expect(new Uint8Array(await g.arrayBuffer())).toEqual(PNG);
  });

  it('upload rejections', async () => {
    const {req} = setup();
    const c = await newChat(req);
    expect((await upload(req, '00000000-0000-4000-8000-000000000000', 'a.png')).status).toBe(404);
    expect((await upload(req, c.id, 'a.svg')).status).toBe(400);
    expect((await upload(req, c.id, 'a.txt')).status).toBe(400);
    expect((await upload(req, c.id, 'a.png', new Uint8Array(MAX_IMAGE_BYTES + 1))).status).toBe(413);
    expect(await readdir(imageDir(c.id)).catch(() => [])).toEqual([]);
  });

  it('serve rejections', async () => {
    const {req} = setup();
    const c = await newChat(req);
    for (const n of ['x.png', '..%2Findex.json', '00000000-0000-4000-8000-000000000000.png'])
      expect((await req(`/api/chats/${c.id}/images/${n}`)).status).toBe(404);
  });

  it('images go to the prompt and the user event', async () => {
    const {req, chat} = setup();
    const c = await newChat(req);
    const n1 = (await (await upload(req, c.id, 'a.png')).json()).name,
      n2 = (await (await upload(req, c.id, 'b.png')).json()).name;
    expect((await sendRaw(req, c.id, {text: 'xem ảnh', images: [n1, n2]})).status).toBe(202);
    await chat.idle();
    const d: ChatDetail = await (await req(`/api/chats/${c.id}`)).json();
    expect(d.events.find(e => e.kind === 'user')).toMatchObject({images: [n1, n2]});
    const text = d.events
      .filter(e => e.kind === 'text')
      .map(e => (e as {text: string}).text)
      .join('\n');
    expect(text).toContain(`Attached images (open each file to look at it):\n- ${path.join(chatDir(), 'images', c.id, n1)}`);
    expect(text).toContain(`- ${path.join(chatDir(), 'images', c.id, n2)}`);
  });

  it('image-only message gets the title Ảnh', async () => {
    const {req, chat} = setup();
    const c = await newChat(req);
    const n = (await (await upload(req, c.id, 'a.png')).json()).name;
    expect((await sendRaw(req, c.id, {text: '', images: [n]})).status).toBe(202);
    await chat.idle();
    expect(((await (await req(`/api/chats/${c.id}`)).json()) as ChatDetail).chat.title).toBe('Ảnh');
  });

  it('send rejections', async () => {
    const {req} = setup();
    const c = await newChat(req);
    const ok = '00000000-0000-4000-8000-000000000000.png';
    expect((await sendRaw(req, c.id, {text: 'x', images: 'a'})).status).toBe(400);
    expect((await sendRaw(req, c.id, {text: 'x', images: [ok, ok, ok, ok, ok]})).status).toBe(400);
    expect((await sendRaw(req, c.id, {text: 'x', images: [ok]})).status).toBe(400);
    expect((await sendRaw(req, c.id, {text: 'x', images: ['../x.png']})).status).toBe(400);
    expect((await sendRaw(req, c.id, {text: '', images: []})).status).toBe(400);
  });
});

describe('one conversation for several variants', () => {
  beforeEach(async () => {
    const projects = path.join(repoRoot(), 'projects');
    await mkdir(path.join(projects, 'p2'));
    await writeFile(path.join(projects, 'p2/storyboard.json'), '{"scenes":[]}');
    await writeFile(path.join(projects, 'p2/variant.json'), JSON.stringify({root: 'p1'}));
    await writeFile(path.join(projects, 'p1/variants.json'), JSON.stringify({
      revision: 1, posts: [], variants: [
        {slug: 'p1', name: 'Original', pageIds: []}, {slug: 'p2', name: 'B', pageIds: []},
      ],
    }));
  });

  it('pins queued edits to their original variant, including checkpoint undo and backup restore', async () => {
    const {req, chat} = setup();
    const c = await newChat(req);
    const base = '/api/chats/' + c.id;
    const post = (url: string, json: object) => req(base + url, {method: 'POST', json});
    const original = path.join(repoRoot(), 'projects/p1/storyboard.json');
    const before = await readFile(original, 'utf8');
    const variant = path.join(repoRoot(), 'projects/p2/storyboard.json');
    const updated = '{"scenes":[{"id":"new"}]}';
    try {
      expect((await send(req, c.id, 'PERMIT')).status).toBe(202);
      await expect.poll(async () => (await chat.get(c.id))?.events.at(-1)?.kind).toBe('request');
      expect((await sendRaw(req, c.id, {slug: 'p2', text: 'PERMIT', mode: 'queue'})).status).toBe(202);
      expect((await chat.meta(c.id)).queue?.[0].slug).toBe('p2');
      expect((await post('/answer', {id: '1', allow: false})).status).toBe(204);
      await expect.poll(async () => (await chat.get(c.id))?.events.filter(e => e.kind === 'request').length).toBe(2);
      expect(chat.state().runs[0]).toMatchObject({slug: 'p2', projectRoot: 'p1'});
      expect((await send(req, c.id, 'new request')).status).toBe(409);
      await writeFile(variant, updated);
      expect((await post('/answer', {id: '1', allow: false})).status).toBe(204);
      await chat.idle();
      const events = (await chat.get(c.id))!.events;
      expect(events.filter(e => e.kind === 'user')).toMatchObject([{slug: 'p1'}, {slug: 'p2'}]);
      const key = events.filter(e => e.kind === 'checkpoint').at(-1)!.id;
      const route = '/checkpoints/' + key;
      expect(await (await req(base + route)).json()).toMatchObject({slug: 'p2', changes: [{after: updated}]});
      const result = await (await post(route, {})).json();
      expect(await readFile(variant, 'utf8')).toBe('{"scenes":[]}');
      expect((await post('/checkpoints/' + result.backupId + '?slug=p2', {})).status).toBe(200);
      expect(await readFile(variant, 'utf8')).toBe(updated);
      expect(await readFile(original, 'utf8')).toBe(before);
    } finally {
      chat.stopAll();
      await chat.idle();
    }
  });

  it('uses the parent chat and the child feedback, and refuses unrelated targets or cross-variant steering', async () => {
    const {req, chat} = setup();
    const c = await (await req('/api/chats', {method: 'POST', json: {slug: 'p2'}})).json();
    expect(c.slug).toBe('p1');
    const post = (body: object) => sendRaw(req, c.id, {slug: 'p2', text: 'STUDIO_TEST', ...body});
    expect((await post({slug: 'elsewhere'})).status).toBe(409);
    const note = await (await req('/api/projects/p2/workspace', {method: 'POST', json: {
      action: 'note', note: {label: 'Lệnh', text: 'Đề xuất'},
    }})).json();
    const noteIds = [note.notes[0].id];
    expect((await post({slug: 'p1', noteIds})).status).toBe(409);
    expect((await post({noteIds, requestId: noteIds[0]})).status).toBe(202);
    await chat.idle();
    expect((await post({slug: 'p1', requestId: noteIds[0]})).status).toBe(409);
    expect((await readWorkspace('p2')).notes[0].sent?.chatId).toBe(c.id);
    expect((await readWorkspace('p2')).decisions).toHaveLength(2);
    expect((await readWorkspace('p1')).decisions).toHaveLength(0);
    try {
      expect((await post({text: 'SLOW'})).status).toBe(202);
      await expect.poll(() => chat.state().runs[0]?.interactive).toBe(true);
      expect((await post({mode: 'steer', slug: 'p1'})).status).toBe(409);
      expect((await post({mode: 'steer', overview: true})).status).toBe(409);
      expect((await post({mode: 'auto', slug: 'p1', overview: true})).status).toBe(202);
      expect((await chat.meta(c.id)).queue?.[0]).toMatchObject({slug: 'p1', overview: true});
    } finally {
      chat.stopAll();
      await chat.idle();
    }
  });

  it('lets independent chats overlap but pauses an ordered queue if the target leaves its group', async () => {
    const {req, chat} = setup();
    const a = await newChat(req), b = await newChat(req), duplicate = await newChat(req);
    const child = {slug: 'p2', text: 'SLOW'};
    try {
      expect((await send(req, a.id, 'PERMIT')).status).toBe(202);
      await expect.poll(async () => (await chat.get(a.id))?.events.at(-1)?.kind).toBe('request');
      expect((await sendRaw(req, b.id, child)).status).toBe(202);
      expect((await sendRaw(req, duplicate.id, child)).status).toBe(409);
      expect(chat.state().runs.map(run => run.slug)).toEqual(['p1', 'p2']);
      expect((await sendRaw(req, a.id, {...child, text: 'STUDIO_TEST', mode: 'auto'})).status).toBe(202);
      chat.stop(b.id);
      await expect.poll(() => chat.projectBusy('p2')).toBe(false);
      await writeFile(path.join(repoRoot(), 'projects/p2/variant.json'), 'null');
      await chat.answer(a.id, '1', {allow: false});
      await chat.idle();
      expect((await chat.meta(a.id)).queue?.[0].slug).toBe('p2');
      expect((await chat.get(a.id))?.events.at(-1)?.kind).toBe('error');
      expect((await readWorkspace('p2')).decisions).toHaveLength(0);
    } finally {
      chat.stopAll();
      await chat.idle();
    }
  });

  it('does not attribute an overview conversation to the variant behind it', async () => {
    const {req, chat} = setup();
    const c = await newChat(req);
    expect((await sendRaw(req, c.id, {slug: 'p2', overview: true, text: 'STUDIO_TEST'})).status).toBe(202);
    await chat.idle();
    const events = (await chat.get(c.id))!.events;
    expect(events[0]).toMatchObject({kind: 'user', overview: true});
    expect(events.some(e => e.kind === 'checkpoint')).toBe(false);
    expect((await readWorkspace('p1')).decisions).toHaveLength(0);
    expect((await readWorkspace('p2')).decisions).toHaveLength(0);
  });
});

describe('interactive sessions', () => {
  it('keeps approvals live, rejects stale replies and restores only the checkpointed changes', async () => {
    const {req, chat} = setup();
    const c = await newChat(req);
    const base = '/api/chats/' + c.id;
    const post = (route: string, json: object) => req(base + route, {method: 'POST', json});
    expect((await send(req, c.id, 'PERMIT')).status).toBe(202);
    await expect.poll(async () => (await chat.get(c.id))?.events.at(-1)?.kind).toBe('request');
    const file = path.join(repoRoot(), 'projects/p1/storyboard.json');
    const old = await readFile(file, 'utf8');
    const updated = '{"scenes":[]}';
    await writeFile(file, updated);
    expect((await sendRaw(req, c.id, {mode: 'steer', text: 'more'})).status).toBe(409);
    expect((await post('/answer', {id: '1', allow: false})).status).toBe(204);
    expect((await post('/answer', {id: '1', allow: true})).status).toBe(409);
    await chat.idle();
    const events = (await chat.get(c.id))!.events;
    expect(events.find(e => e.kind === 'resolved')).toMatchObject({id: '1', answer: {allow: false}});
    const checkpoint = events.find(e => e.kind === 'checkpoint')!;
    const route = '/checkpoints/' + checkpoint.id;
    expect((await (await req(base + route)).json()).changes).toMatchObject([{before: old, after: updated}]);
    const result = await (await post(route, {})).json();
    expect(await readFile(file, 'utf8')).toBe(old);
    expect((await post('/checkpoints/' + result.backupId, {})).status).toBe(200);
    expect(await readFile(file, 'utf8')).toBe(updated);
  });
  it('never starts a turn for a queue request arriving after stop', async () => {
    const {req, chat} = setup();
    const c = await newChat(req);
    await send(req, c.id, 'SLOW');
    expect((await req('/api/chats/' + c.id, {method: 'PATCH', json: {archived: true}})).status).toBe(409);
    chat.stop(c.id);
    expect((await sendRaw(req, c.id, {mode: 'queue', text: 'late'})).status).toBe(409);
    await chat.idle();
    expect((await sendRaw(req, c.id, {mode: 'queue', text: 'late'})).status).toBe(409);
    expect((await chat.get(c.id))?.events.filter(e => e.kind === 'user')).toHaveLength(1);
  });
  it('stores independent project turns, edits the persistent queue and pauses it on stop', async () => {
    const {req, chat} = setup();
    const c = await newChat(req);
    const other: ChatMeta = await (await req('/api/chats', {method: 'POST', json: {slug: 'p2'}})).json();
    const post = (path: string, json: object) => req('/api/chats/' + path, {method: 'POST', json});
    expect((await send(req, c.id, 'SLOW')).status).toBe(202);
    expect((await post(other.id + '/messages', {text: 'SLOW', account: 'claude', slug: 'p2'})).status).toBe(202);
    expect((await post(c.id + '/messages', {text: 'queued', account: 'claude', slug: 'p1', mode: 'queue'})).status).toBe(202);
    const get = async () => (await req('/api/chats/' + c.id)).json();
    const [item] = (await get()).chat.queue;
    expect((await post(c.id + '/queue', {id: item.id, action: 'edit', text: 'later'})).status).toBe(200);
    chat.stopAll();
    await chat.idle();
    expect((await get()).chat.queue[0].text).toBe('later');
    expect((await post(c.id + '/queue', {id: item.id, action: 'run'})).status).toBe(200);
    await chat.idle();
    expect((await get()).chat.queue).toEqual([]);
    expect((await get()).events.at(-1).kind).toBe('done');
  });
  it('forks at a transcript boundary into a different engine with independent state', async () => {
    const {req, chat} = setup();
    const c = await newChat(req);
    await send(req, c.id, 'First');
    await chat.idle();
    const fork = await req('/api/chats/' + c.id + '/fork', {method: 'POST', json: {engine: 'codex', index: 0}});
    expect(fork.status).toBe(201);
    const copy = await fork.json();
    expect(copy).toMatchObject({engine: 'codex', slug: 'p1', started: false});
    expect((await chat.get(copy.id))?.events[0]).toMatchObject({kind: 'user', text: 'First'});
    await send(req, copy.id, 'Second', 'codex');
    await chat.idle();
    expect((await chat.get(copy.id))?.events.some(e => e.kind === 'text' && e.text.includes('First'))).toBe(true);
  });
});

describe('research turns', () => {
  const research = (fields: object) => 'STUDIO_RESEARCH_JSON ' + JSON.stringify(fields);
  const claims = 'Xem bằng: python3 tools/sources.py claims projects/p1';
  const texts = (events: ChatDetail['events'], kind: 'user' | 'text' | 'notice') =>
    events.flatMap(e => (e.kind === kind ? [e.text] : []));

  it('cannot be requested from the HTTP body', async () => {
    const {req, chat} = setup();
    const c = await newChat(req);
    expect((await sendRaw(req, c.id, {text: 'hi', access: 'research'})).status).toBe(400);
    expect((await sendRaw(req, c.id, {text: 'hi', research: {topic: 'RESEARCH_SAVE'}, access: 'full'})).status).toBe(202);
    await chat.idle();
    const {events, chat: meta} = (await chat.get(c.id))!;
    expect(texts(events, 'user')).toEqual(['hi']);
    expect(meta.access).toBe('full');
    expect(meta.queue ?? []).toEqual([]);
  });

  it('runs in a new session, then sends the counts, not the reply, to the original session', async () => {
    const {req, chat} = setup();
    const c = await newChat(req);
    const attachment = path.join(imageDir(c.id), '00000000-0000-4000-8000-000000000001.png');
    await mkdir(imageDir(c.id), {recursive: true});
    await writeFile(attachment, 'png');
    const fields = {topic: 'RESEARCH_SAVE tỷ lệ', questions: ['Bao nhiêu?'], urls: ['https://example.org/a'], files: [attachment]};
    expect((await send(req, c.id, research(fields))).status).toBe(202);
    await chat.idle();
    const {events, chat: meta} = (await chat.get(c.id))!;
    const followup = 'Đã đọc nguồn: 1 nguồn, 2 nhận định. ' + claims;
    expect(texts(events, 'user')).toEqual([research(fields), 'Đọc nguồn: RESEARCH_SAVE tỷ lệ', followup]);
    const [summary, reply, next] = texts(events, 'text');
    expect(summary).toBe('Tôi sẽ đọc nguồn.');
    expect(reply).toMatch(/^RESEARCH_REPLY web text mode=new sid=/);
    expect(reply).not.toContain(c.id);
    expect(next).toBe('acc=default mode=resume sys=yes prompt=' + followup);
    expect(texts(events, 'notice')).toContain('Đã xếp hàng lượt đọc nguồn: RESEARCH_SAVE tỷ lệ');
    expect(meta).toMatchObject({access: 'workspace', queue: [], started: true});
    expect(events.filter(e => e.kind === 'done')).toHaveLength(3);
  });

  it.each([
    ['an empty topic', {topic: ''}],
    ['a long question', {topic: 'x', questions: ['q'.repeat(501)]}],
    ['too many questions', {topic: 'x', questions: Array.from({length: 11}, (_, i) => 'q' + i)}],
    ['too many links', {topic: 'x', urls: Array.from({length: 11}, (_, i) => 'https://example.org/' + i)}],
    ['a link that is not http', {topic: 'x', urls: ['file:///etc/passwd']}],
    ['a file outside the chat attachments', {topic: 'x', files: ['/etc/passwd']}],
    ['a missing attachment', {topic: 'x', files: ['/tmp/00000000-0000-4000-8000-000000000001.png']}],
  ])('ignores a block with %s and says so', async (_, fields) => {
    const {req, chat} = setup();
    const c = await newChat(req);
    await send(req, c.id, research(fields));
    await chat.idle();
    const {events, chat: meta} = (await chat.get(c.id))!;
    expect(texts(events, 'user')).toHaveLength(1);
    expect(texts(events, 'notice')).toEqual(['Yêu cầu đọc nguồn không hợp lệ nên đã bị bỏ qua.']);
    expect(meta.queue ?? []).toEqual([]);
  });

  it('still queues a follow-up that says the research failed', async () => {
    const {req, chat} = setup();
    const c = await newChat(req);
    await send(req, c.id, research({topic: 'RESEARCH_FAIL'}));
    await chat.idle();
    const {events, chat: meta} = (await chat.get(c.id))!;
    expect(events.at(-1)).toMatchObject({kind: 'error'});
    expect(meta.queue).toMatchObject([{text: 'Lượt đọc nguồn bị lỗi. Đã lưu: 0 nguồn, 0 nhận định. ' + claims, access: 'workspace', slug: 'p1'}]);
    expect(meta.queue?.[0]).not.toHaveProperty('research');
  });

  it('still queues a follow-up when the research is stopped', async () => {
    const {req, chat} = setup();
    const c = await newChat(req);
    await send(req, c.id, research({topic: 'RESEARCH_SLOW'}));
    await expect.poll(() => chat.state().runs[0]?.access).toBe('research');
    expect((await sendRaw(req, c.id, {text: 'thêm', mode: 'steer'})).status).toBe(409);
    chat.stop(c.id);
    await chat.idle();
    expect((await chat.meta(c.id)).queue).toMatchObject([{text: 'Lượt đọc nguồn đã bị dừng. Đã lưu: 0 nguồn, 0 nhận định. ' + claims}]);
  });

  it('refuses a second request while one is queued and keeps the queued template fixed', async () => {
    const {req, chat} = setup();
    const c = await newChat(req);
    await send(req, c.id, 'first');
    await chat.idle();
    const queued = {text: 'Đọc nguồn: RESEARCH_SAVE', images: [], account: 'claude', access: 'research' as const, slug: 'p1', screen: '/p/p1',
      id: '00000000-0000-4000-8000-00000000000a', research: {topic: 'RESEARCH_SAVE', questions: [], urls: [], files: [], returnAccess: 'workspace' as const}};
    const asking = {text: research({topic: 'khác'}), images: [], account: 'claude', access: 'workspace' as const, slug: 'p1', screen: '/p/p1',
      id: '00000000-0000-4000-8000-00000000000b'};
    await updateIndex(list => list.map(x => (x.id === c.id ? {...x, queue: [queued, asking]} : x)));
    const post = (json: object) => req('/api/chats/' + c.id + '/queue', {method: 'POST', json});
    expect((await post({id: queued.id, action: 'edit', text: 'đổi lệnh'})).status).toBe(409);
    expect((await post({id: asking.id, action: 'run'})).status).toBe(200);
    await chat.idle();
    const {events, chat: meta} = (await chat.get(c.id))!;
    expect(texts(events, 'notice')).toContain('Đã có một lượt đọc nguồn đang chờ nên yêu cầu mới bị từ chối.');
    expect(texts(events, 'user').filter(t => t.startsWith('Đọc nguồn:'))).toEqual(['Đọc nguồn: RESEARCH_SAVE']);
    expect(texts(events, 'user').at(-1)).toBe('Đã đọc nguồn: 1 nguồn, 2 nhận định. ' + claims);
    expect(meta.queue).toEqual([]);
  });

  it('queues nothing in a Codex chat and says research runs only with Claude', async () => {
    const {req, chat} = setup();
    const c: ChatMeta = await (await req('/api/chats', {method: 'POST', json: {slug: 'p1', engine: 'codex'}})).json();
    await send(req, c.id, research({topic: 'tìm số liệu'}), 'codex');
    await chat.idle();
    const {events, chat: meta} = (await chat.get(c.id))!;
    expect(texts(events, 'notice')).toEqual(['Lượt đọc nguồn hiện chỉ chạy với Claude. Hãy chuyển sang Claude để đọc nguồn.']);
    expect(texts(events, 'user')).toHaveLength(1);
    expect(texts(events, 'text')).toEqual(['Tôi sẽ đọc nguồn.']);
    expect(meta.queue ?? []).toEqual([]);
  });

  it('drops a queued research item that cannot start and queues its failed follow-up', async () => {
    const {req, chat} = setup();
    const c = await newChat(req);
    await send(req, c.id, 'first');
    await chat.idle();
    const queued = {text: 'Đọc nguồn: x', images: [], account: 'removed', access: 'research' as const, slug: 'p1', screen: '/p/p1',
      id: '00000000-0000-4000-8000-00000000000c', research: {topic: 'x', questions: [], urls: [], files: [], returnAccess: 'full' as const}};
    await updateIndex(list => list.map(x => (x.id === c.id ? {...x, queue: [queued]} : x)));
    expect((await req('/api/chats/' + c.id + '/queue', {method: 'POST', json: {id: queued.id, action: 'run'}})).status).toBe(400);
    expect((await chat.meta(c.id)).queue).toMatchObject([{access: 'full', slug: 'p1',
      text: 'Lượt đọc nguồn không bắt đầu được. Đã lưu: 0 nguồn, 0 nhận định. Xem bằng: python3 tools/sources.py claims projects/p1'}]);
    expect((await chat.meta(c.id)).queue?.[0]).not.toHaveProperty('research');
  });

  it('never stores the research thread on a Codex chat (policy kept, not enabled)', async () => {
    codexResearch.enabled = true;
    try {
      const {req, chat} = setup();
      const c: ChatMeta = await (await req('/api/chats', {method: 'POST', json: {slug: 'p1', engine: 'codex'}})).json();
      await send(req, c.id, research({topic: 'tìm số liệu'}), 'codex');
      await chat.idle();
      const {events, chat: meta} = (await chat.get(c.id))!;
      const [, reply, next] = texts(events, 'text');
      expect(reply).toMatch(/^RESEARCH_REPLY mode=new thread=/);
      expect(reply).not.toContain(meta.threadId!);
      expect(next).toContain('mode=resume thread=' + meta.threadId);
      expect(next).toContain('prompt=Đã đọc nguồn: 0 nguồn, 0 nhận định. ' + claims);
    } finally { codexResearch.enabled = false; }
  });
});
