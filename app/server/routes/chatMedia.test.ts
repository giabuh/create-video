import {createHash} from 'node:crypto';
import {mkdir, readdir, symlink, writeFile} from 'node:fs/promises';
import path from 'node:path';
import {beforeEach, expect, it} from 'vitest';
import smoke from '../../../studio/fixtures/smoke-props.json';
import {imageDir} from '../chat/images.ts';
import {makeClaudeHome} from '../chat/testHome.ts';
import {safeJoin, repoRoot} from '../paths.ts';
import {makeTestRoot} from '../testRoot.ts';
import {chatMediaRoutes} from './chatMedia.ts';
import {setup} from './testApp.ts';

beforeEach(async () => {
  const root = await makeTestRoot();
  await mkdir(path.join(root, 'samples'));
  delete process.env.REEL_CHAT_DIR;
  process.env.REEL_CLAUDE_HOME = await makeClaudeHome();
  process.env.REEL_CLAUDE_BIN = path.join(import.meta.dirname, '../chat/fake-claude.mjs');
});

async function session() {
  const deps = setup();
  deps.app.route('/api', chatMediaRoutes({...deps, ports: [5317]}));
  const create = async () => (await (await deps.req('/api/chats', {method: 'POST', json: {slug: 'p1'}})).json()).id as string;
  const base = '/api/chats/' + await create();
  return {...deps, base, create};
}

it('opens a PDF only in its chat and persists the attachment alongside the user message', async () => {
  const {req, base, create, chat} = await session();
  const body = '%PDF-1.7\n%%EOF';
  const upload = await req(base + '/media/notes.PDF', {method: 'PUT', body});
  expect(upload.status).toBe(201);
  const {name} = await upload.json();
  expect(name).toMatch(/^[a-f0-9-]{36}\.pdf$/);
  const result = await req(base + '/media/' + name);
  expect(result.headers.get('content-type')).toBe('application/pdf');
  expect(result.headers.get('x-content-type-options')).toBe('nosniff');
  expect(await result.text()).toBe(body);
  expect((await req('/api/chats/' + await create() + '/media/' + name)).status).toBe(404);
  expect((await req(base + '/messages', {method: 'POST', json: {account: 'claude', text: 'Đọc', images: [name]}})).status).toBe(202);
  await chat.idle();
  const detail = await (await req(base)).json();
  expect(detail.events).toContainEqual(expect.objectContaining({kind: 'user', images: [name]}));
  expect(JSON.stringify(detail.events)).toContain('Attached files');
});

it.each([
  ['video.mp4', '0000ftypisom0000', 'video/mp4'],
  ['nhạc.mp3', 'ID3abcdefghijklm', 'audio/mpeg'],
])('allows seeking within %s', async (file, body, mime) => {
  const {req, base} = await session();
  const upload = await req(base + '/media/' + encodeURIComponent(file), {method: 'PUT', body});
  expect(upload.status).toBe(201);
  const {name} = await upload.json();
  const result = await req(base + '/media/' + name, {headers: {Range: 'bytes=4-7'}});
  expect(result.status).toBe(206);
  expect(result.headers.get('content-type')).toBe(mime);
  expect(await result.text()).toBe(body.slice(4, 8));
});

it('rejects unsupported, empty, disguised, oversized and unsafe uploads before publishing', async () => {
  const {req, base} = await session();
  const put = (file: string, body: string, size?: number) => req(base + '/media/' + file,
    {method: 'PUT', body, headers: size ? {'content-length': String(size)} : {}});
  expect((await put('doc.pdf', '', 51 * 1024 * 1024)).status).toBe(413);
  expect((await put('doc.pdf', '')).status).toBe(400);
  expect((await put('doc.pdf', '<script>alert(1)</script>')).status).toBe(400);
  expect((await put('foo.mp4', '%PDF-1.5')).status).toBe(400);
  expect((await put('foo.svg', '<svg/>')).status).toBe(400);
  expect((await put('..%2Ffoo.pdf', '%PDF-1.7')).status).toBe(400);
  expect((await req('/api/chats/unknown/media/a.pdf', {method: 'PUT', body: '%PDF-1.7'})).status).toBe(404);
  expect((await req(base + '/media/..%2Fdoc.pdf')).status).toBe(404);
});

it('caps actual bytes even with no length header and cleans up the partial upload', async () => {
  const {req, base} = await session();
  const chunk = Buffer.alloc(1024 * 1024);
  chunk.write('%PDF-1.7');
  let sent = 0;
  const body = new ReadableStream({pull(c) { if (++sent <= 52) c.enqueue(chunk); else c.close(); }});
  const result = await req(base + '/media/doc.pdf', {method: 'PUT', body, duplex: 'half'} as RequestInit);
  expect(result.status).toBe(413);
  expect(await readdir(imageDir(base.split('/').at(-1)!))).toEqual([]);
});

it('does not follow symlinks into another chat or project', async () => {
  const {req, create, base} = await session();
  const other = await create();
  const {name} = await (await req(base + '/media/doc.pdf', {method: 'PUT', body: '%PDF-1.5'})).json();
  await symlink(imageDir(base.split('/').at(-1)!), imageDir(other));
  const url = '/api/chats/' + other + '/media/';
  expect((await req(url + name)).status).toBe(404);
  expect((await req(url + 'x.pdf', {method: 'PUT', body: '%PDF-1.5'})).status).toBe(404);
});

const capturePath = '/api/projects/p1/chat-frame/';
it('only captures existing frames of local projects using strict decimal frame numbers', async () => {
  const {req} = await session();
  const post = (url: string) => req(url, {method: 'POST'});
  expect((await post('/api/projects/..%2Fp1/chat-frame/0')).status).toBe(400);
  expect((await post(capturePath + '0')).status).toBe(404);
  await writeFile(safeJoin('projects', 'p1', 'render-props.json'), JSON.stringify(smoke));
  expect((await req(capturePath + '1', {method: 'POST', headers: {'X-Preview-Hash': 'stale'}})).status).toBe(409);
  for (const bad of ['-1', '1.5', '330', '1e2', '--help', '2%20--output=foo'])
    expect((await post(capturePath + bad)).status).toBe(400);
  await symlink(safeJoin('projects', 'p1'), safeJoin('projects', 'p2'));
  expect((await post('/api/projects/p2/chat-frame/0')).status).toBe(404);
});

// Opt in to a real browser and the studio bundle. No external footage or model needed.
it.runIf(process.env.REEL_TEST_CAPTURE)('renders different moments of the current composition to PNG', async () => {
  const {req} = await session();
  const studio = path.join(repoRoot(), 'studio');
  await mkdir(path.join(studio, 'public'), {recursive: true});
  await symlink(path.resolve(import.meta.dirname, '../../../studio/src'), path.join(studio, 'src'));
  const props = {...smoke, music: null, cta: null, scenes: [{...smoke.scenes[2], start: 0}], totalSeconds: 3};
  await writeFile(safeJoin('projects', 'p1', 'render-props.json'), JSON.stringify(props));
  const capture = async (frame: number) => {
    const hash = createHash('sha256').update(JSON.stringify(props)).digest('hex');
    const r = await req(capturePath + frame, {method: 'POST', headers: {'X-Preview-Hash': hash}});
    expect(r.headers.get('content-type')).toBe('image/png');
    const png = Buffer.from(await r.arrayBuffer());
    expect(png.toString('ascii', 1, 4)).toBe('PNG');
    expect(png.readUInt32BE(16)).toBe(1080);
    return png;
  };
  expect((await capture(30)).equals(await capture(75))).toBe(false);
}, 120_000);
