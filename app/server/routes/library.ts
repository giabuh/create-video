import {lstat, readdir, readFile, rm, stat} from 'node:fs/promises';
import path from 'node:path';
import {checkReferences} from './history.ts';
import {Hono} from 'hono';
import {MEDIA_EXTS, MUSIC_EXTS, PathError, safeJoin} from '../paths.ts';
import {Conflict, readJsonOr, writeJsonAtomic} from '../store.ts';
import type {LibraryIndex, LibraryResponse, MusicFile} from '../../shared/types.ts';
import {bodyOf, HttpError, ingestBusy, isObj, mtimeField, plainName, readStoryboardOrNull} from './util.ts';
import type {Deps} from './util.ts';

const libName = (raw: string): string => {
  const n = plainName(raw);
  if (!MEDIA_EXTS.includes(path.extname(n).toLowerCase())) throw new PathError('not a media file');
  return n;
};
const indexFile = () => safeJoin('library', 'media-index.json');
const SOURCE_ID_RE = /^[a-z0-9-]{1,80}$/;

/** media name -> ["<slug> · <sceneId>"] over every project storyboard */
async function usageMap(): Promise<Record<string, string[]>> {
  const usage: Record<string, string[]> = Object.create(null);
  const dirs = (await readdir(safeJoin('projects'), {withFileTypes: true}).catch(() => [])).filter(d => d.isDirectory());
  const sbs = await Promise.all(dirs.map(d => readStoryboardOrNull(d.name)));
  dirs.forEach((d, i) => {
    for (const scene of sbs[i]?.data.scenes ?? []) for (const m of scene.media ?? []) (usage[m.src] ??= []).push(`${d.name} · ${scene.id}`);
  });
  return {...usage};
}

export function libraryRoutes({jobs}: Deps): Hono {
  const app = new Hono();
  const busy = () => { if (ingestBusy(jobs)) throw new HttpError(423, 'ingest running'); };

  app.get('/music', async c => {
    const dir = safeJoin('music');
    const names = (await readdir(dir).catch(() => [] as string[]))
      .filter(n => !n.startsWith('.') && MUSIC_EXTS.includes(path.extname(n).toLowerCase())).sort();
    const files: MusicFile[] = await Promise.all(names.map(async name => ({name, bytes: (await stat(path.join(dir, name))).size})));
    return c.json(files);
  });

  app.delete('/music/:name', async c => {
    const name = plainName(c.req.param('name'));
    if (!MUSIC_EXTS.includes(path.extname(name).toLowerCase())) throw new HttpError(400, 'not a music file');
    const dirs = await readdir(safeJoin('projects'), {withFileTypes: true}).catch(() => []);
    const sbs = await Promise.all(dirs.map(d => readStoryboardOrNull(d.name)));
    dirs.forEach((d, i) => { if (sbs[i]?.data.music?.file === name) throw new HttpError(409, `Dự án "${d.name}" đang dùng bài nhạc này`); });
    await stat(safeJoin('music', name)).catch(() => { throw new HttpError(404, 'unknown music'); });
    await checkReferences(name, c.req.query('history'));
    await rm(safeJoin('music', name));
    return c.body(null, 204);
  });

  app.get('/sfx', async c => {
    const dir = safeJoin('sfx');
    const names = (await readdir(dir).catch(() => [] as string[]))
      .filter(n => !n.startsWith('.') && MUSIC_EXTS.includes(path.extname(n).toLowerCase())).sort();
    const files: MusicFile[] = await Promise.all(names.map(async name => ({name, bytes: (await stat(path.join(dir, name))).size})));
    return c.json(files);
  });

  app.delete('/sfx/:name', async c => {
    const name = plainName(c.req.param('name'));
    if (!MUSIC_EXTS.includes(path.extname(name).toLowerCase())) throw new HttpError(400, 'not a sound file');
    await stat(safeJoin('sfx', name)).catch(() => { throw new HttpError(404, 'unknown sfx'); });
    await checkReferences(name, c.req.query('history'));
    await rm(safeJoin('sfx', name));
    return c.body(null, 204);
  });

  app.get('/library', async c => {
    const idx = await readJsonOr<LibraryIndex>(indexFile(), {});
    return c.json({...idx, usage: await usageMap()} satisfies LibraryResponse);
  });

  // Preview of a saved source for the script view: only library/sources/<id>/preview.jpg, never a symlink.
  app.get('/library/sources/:id/preview', async c => {
    const id = c.req.param('id');
    const missing = () => new HttpError(404, 'Không tìm thấy ảnh xem trước.');
    if (!SOURCE_ID_RE.test(id)) throw missing();
    const file = safeJoin('library', 'sources', id, 'preview.jpg');
    const ok = await Promise.all([lstat(safeJoin('library', 'sources')), lstat(safeJoin('library', 'sources', id)), lstat(file)])
      .then(([root, dir, f]) => root.isDirectory() && dir.isDirectory() && f.isFile(), () => false);
    if (!ok) throw missing();
    c.header('Content-Type', 'image/jpeg');
    c.header('X-Content-Type-Options', 'nosniff');
    return c.body(await readFile(file).catch(() => { throw missing(); }));
  });

  app.put('/library/:name', async c => {
    busy();
    const name = libName(c.req.param('name'));
    const b = await bodyOf(c);
    if (!isObj(b.entry)) throw new HttpError(400, 'entry must be an object');
    const baseMtime = mtimeField(b.baseMtime);
    const cur = await readJsonOr<LibraryIndex>(indexFile(), {});
    if (cur.mtime !== baseMtime) throw new Conflict(cur.data, cur.mtime);
    if (!Object.hasOwn(cur.data, name)) throw new HttpError(404, 'unknown media');
    return c.json({mtime: await writeJsonAtomic(indexFile(), {...cur.data, [name]: b.entry}, cur.mtime)});
  });

  app.delete('/library/:name', async c => {
    busy();
    const name = libName(c.req.param('name'));
    const used = (await usageMap())[name];
    if (used) throw new HttpError(409, 'in-use', used);
    const idx = await readJsonOr<LibraryIndex>(indexFile(), {});
    const file = safeJoin('library', name);
    const onDisk = await readdir(safeJoin('library')).then(l => l.includes(name), () => false);
    if (!onDisk && !Object.hasOwn(idx.data, name)) throw new HttpError(404, 'unknown media');
    const stem = path.parse(name).name;
    await checkReferences(name, c.req.query('history'));
    await rm(file, {force: true});
    await rm(safeJoin('library', 'thumbs', `${stem}.jpg`), {force: true});
    if (Object.hasOwn(idx.data, name)) {
      const {[name]: _gone, ...rest} = idx.data;
      await writeJsonAtomic(indexFile(), rest, idx.mtime).catch(async e => { // index changed under us: retry once on fresh data
        if (!(e instanceof Conflict)) throw e;
        const {[name]: _g, ...rest2} = e.current as LibraryIndex;
        await writeJsonAtomic(indexFile(), rest2, e.mtime);
      });
    }
    return c.body(null, 204);
  });
  return app;
}
