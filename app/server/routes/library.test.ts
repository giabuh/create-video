import {mkdir, readFile, stat, symlink, writeFile} from 'node:fs/promises';
import path from 'node:path';
import {describe, expect, it} from 'vitest';
import {makeTestRoot} from '../testRoot.ts';
import {setup} from './testApp.ts';

const entry = {type: 'image', description: 'd', tags: []};
async function seed() {
  const root = await makeTestRoot();
  await writeFile(path.join(root, 'library/a.jpg'), 'AAA');
  await writeFile(path.join(root, 'library/b.jpg'), 'BBB');
  await mkdir(path.join(root, 'library/thumbs'));
  await writeFile(path.join(root, 'library/thumbs/b.jpg'), 'T');
  await writeFile(path.join(root, 'library/media-index.json'), JSON.stringify({'a.jpg': entry, 'b.jpg': entry}));
  return root;
}
const useP1 = (root: string) => writeFile(path.join(root, 'projects/p1/storyboard.json'), JSON.stringify({scenes: [{id: 's1', media: [{src: 'a.jpg'}]}]}));

describe('library routes', () => {
  it('GET /music lists audio files with sizes, sorted, skipping others', async () => {
    const root = await makeTestRoot();
    await mkdir(path.join(root, 'music'), {recursive: true});
    await writeFile(path.join(root, 'music/Sôi động 1.mp3'), 'xyz');
    await writeFile(path.join(root, 'music/a.wav'), 'ab');
    await writeFile(path.join(root, 'music/notes.txt'), 'n');
    await writeFile(path.join(root, 'music/.hidden.mp3'), 'h');
    expect(await (await setup().req('/api/music')).json()).toEqual([{name: 'Sôi động 1.mp3', bytes: 3}, {name: 'a.wav', bytes: 2}].sort((x, y) => x.name < y.name ? -1 : 1));
  });
  it('GET/DELETE /sfx lists audio files, deletes, rejects bad extension', async () => {
    const root = await makeTestRoot();
    await writeFile(path.join(root, 'sfx/whoosh-a.mp3'), 'abc');
    await writeFile(path.join(root, 'sfx/SOURCES.md'), 'n');
    const {req} = setup();
    expect(await (await req('/api/sfx')).json()).toEqual([{name: 'whoosh-a.mp3', bytes: 3}]);
    expect((await req('/api/sfx/x.md', {method: 'DELETE'})).status).toBe(400);
    expect((await req('/api/sfx/whoosh-a.mp3', {method: 'DELETE'})).status).toBe(204);
    expect((await req('/api/sfx/whoosh-a.mp3', {method: 'DELETE'})).status).toBe(404);
    expect(await (await req('/api/sfx')).json()).toEqual([]);
  });
  it('DELETE /music removes a file unless a project uses it', async () => {
    const root = await makeTestRoot();
    await mkdir(path.join(root, 'music'), {recursive: true});
    await writeFile(path.join(root, 'music/a.mp3'), 'a');
    await writeFile(path.join(root, 'music/b.mp3'), 'b');
    await mkdir(path.join(root, 'projects/p1'), {recursive: true});
    await writeFile(path.join(root, 'projects/p1/storyboard.json'), JSON.stringify({scenes: [], music: {file: 'b.mp3'}}));
    const {req} = setup();
    expect((await req('/api/music/a.mp3', {method: 'DELETE'})).status).toBe(204);
    expect((await req('/api/music/b.mp3', {method: 'DELETE'})).status).toBe(409);
    expect((await req('/api/music/a.mp3', {method: 'DELETE'})).status).toBe(404);
    expect((await req('/api/music/x.txt', {method: 'DELETE'})).status).toBe(400);
    expect(await (await req('/api/music')).json()).toEqual([{name: 'b.mp3', bytes: 1}]);
  });
  it('missing index -> empty', async () => {
    const root = await makeTestRoot();
    await import('node:fs/promises').then(f => f.rm(path.join(root, 'library/media-index.json')));
    expect(await (await setup().req('/api/library')).json()).toEqual({data: {}, mtime: 0, usage: {}});
  });
  it('index + usage; PUT conflict and ok; ingest lock', async () => {
    const root = await seed(); await useP1(root);
    const {req, jobs} = setup();
    const lib = await (await req('/api/library')).json();
    expect(lib.usage).toEqual({'a.jpg': ['p1 · s1']});
    const put = (baseMtime: number) => req('/api/library/a.jpg', {method: 'PUT', json: {entry: {...entry, description: 'new'}, baseMtime}});
    expect((await put(lib.mtime - 5000)).status).toBe(409);
    expect((await put(lib.mtime)).status).toBe(200);
    expect(JSON.parse(await readFile(path.join(root, 'library/media-index.json'), 'utf8'))['a.jpg'].description).toBe('new');
    expect((await req('/api/library/zzz.jpg', {method: 'PUT', json: {entry, baseMtime: (await (await req('/api/library')).json()).mtime}})).status).toBe(404);
    jobs.enqueue({kind: 'ingest', lane: 'io', label: 'i', cancellable: true, run: ctx => new Promise((_r, rej) => ctx.signal.addEventListener('abort', () => rej(new Error('x'))))});
    expect((await put(1)).status).toBe(423);
    expect((await req('/api/library/b.jpg', {method: 'DELETE'})).status).toBe(423);
  });
  it('delete: in-use 409, unused removes file, thumb, entry', async () => {
    const root = await seed(); await useP1(root);
    const {req} = setup();
    const r = await req('/api/library/a.jpg', {method: 'DELETE'});
    expect(r.status).toBe(409);
    expect(await r.json()).toEqual({error: 'in-use', details: ['p1 · s1']});
    expect((await req('/api/library/b.jpg', {method: 'DELETE'})).status).toBe(204);
    await expect(stat(path.join(root, 'library/b.jpg'))).rejects.toThrow();
    await expect(stat(path.join(root, 'library/thumbs/b.jpg'))).rejects.toThrow();
    expect(Object.keys(JSON.parse(await readFile(path.join(root, 'library/media-index.json'), 'utf8')))).toEqual(['a.jpg']);
    expect((await req('/api/library/media-index.json', {method: 'DELETE'})).status).toBe(400);
    expect((await req('/api/library/..%2Fconfig.json', {method: 'DELETE'})).status).toBe(400);
  });
});

describe('GET /library/sources/:id/preview', () => {
  const jpeg = Buffer.from([255, 216, 255, 224, 0, 16, 74, 70, 73, 70, 0, 255, 217]);
  it('serves library/sources/<id>/preview.jpg as a nosniff jpeg', async () => {
    const root = await makeTestRoot();
    await mkdir(path.join(root, 'library/sources/meta-ads-3f2a91c0'), {recursive: true});
    await writeFile(path.join(root, 'library/sources/meta-ads-3f2a91c0/preview.jpg'), jpeg);
    const res = await setup().req('/api/library/sources/meta-ads-3f2a91c0/preview');
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('image/jpeg');
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    expect(Buffer.from(await res.arrayBuffer())).toEqual(jpeg);
  });
  it('404s for a bad id, a missing preview or anything but a regular preview.jpg', async () => {
    const root = await makeTestRoot();
    await mkdir(path.join(root, 'library/sources/ok-1'), {recursive: true});
    await mkdir(path.join(root, 'library/sources/dir-1/preview.jpg'), {recursive: true});
    await mkdir(path.join(root, 'library/sources/link-1'), {recursive: true});
    await writeFile(path.join(root, 'library/secret.jpg'), jpeg);
    await symlink(path.join(root, 'library/secret.jpg'), path.join(root, 'library/sources/link-1/preview.jpg'));
    await mkdir(path.join(root, 'library/sources/upper'), {recursive: true});
    await writeFile(path.join(root, 'library/sources/upper/preview.jpg'), jpeg);
    const {req} = setup();
    for (const id of ['Upper', 'ok.1', 'a_b', '%2e%2e', '..', 'a%2Fb', 'a'.repeat(81), 'ok-1', 'dir-1', 'link-1', 'missing'])
      expect((await req(`/api/library/sources/${id}/preview`)).status, id).toBe(404);
    expect((await req(`/api/library/sources/${'a'.repeat(80)}/preview`)).status).toBe(404);
  });
  it('serves an id of exactly 80 characters', async () => {
    const root = await makeTestRoot();
    const id = 'a'.repeat(80);
    await mkdir(path.join(root, 'library/sources', id), {recursive: true});
    await writeFile(path.join(root, 'library/sources', id, 'preview.jpg'), jpeg);
    expect((await setup().req(`/api/library/sources/${id}/preview`)).status).toBe(200);
  });
});
