import {createHash, randomUUID} from 'node:crypto';
import {lstat, readdir, rename, rmdir, unlink, writeFile} from 'node:fs/promises';
import path from 'node:path';
import {promisify} from 'node:util';
import {gzip, gunzip} from 'node:zlib';
import type {HistoryPoint, HistoryUsage} from '../../shared/history.ts';
import {MEDIA_EXTS, MUSIC_EXTS} from '../paths.ts';
import {HttpError, isObj, slugParam} from '../routes/util.ts';
import {chatDir, readIndex} from './store.ts';
import {parseObject, type Sources} from './historyParts.ts';
import {bytes, diff, directory, identity, load, location, missing, text, unsafe, validateSources} from './historySources.ts';

const zip = promisify(gzip), unzip = promisify(gunzip);
const digest = (data: string) => createHash('sha256').update(data).digest('hex');
const dir = (slug: string) => path.join(chatDir(), 'history', slugParam(slug));
const indexFile = (slug: string) => path.join(dir(slug), 'index.json');
const blob = (slug: string, hash: string) => {
  if (!/^[a-f0-9]{64}$/.test(hash)) throw unsafe();
  return path.join(dir(slug), hash + '.gz');
};
export const protectedPoint = (p: HistoryPoint) => p.pinned || p.approved;
export const notFound = () => new HttpError(404, 'Không tìm thấy mốc này. Có thể mốc đã được dọn.');
type Saved = HistoryPoint & {
  projectId: string | null;
  chatId?: string;
  group?: string;
  before: Sources;
  after: Sources;
};
type BlobInfo = {bytes: number; media: string[]};
type Index = {points: Saved[]; blobs: Record<string, BlobInfo>};
export type Meta = Pick<HistoryPoint, 'label'> & Partial<Pick<Saved, 'id' | 'actor' | 'approved' | 'pinned' | 'chatId' | 'group' | 'at'>>;

const mediaExtensions = new Set([...MEDIA_EXTS, ...MUSIC_EXTS]);
export function mediaNames(raw: string) {
  const names = new Set<string>();
  function visit(v: unknown) {
    if (typeof v === 'string') {
      if (mediaExtensions.has(path.extname(v).toLowerCase())) names.add(path.basename(v));
    } else if (v && typeof v === 'object') Object.values(v).forEach(visit);
  }
  visit(parseObject(raw));
  return [...names];
}

// The project index contains immutable file identities only. Each distinct
// source is compressed once, including files shared with protected milestones.
async function storeSources(slug: string, index: Index, sources: Sources) {
  const hashes: Sources = {};
  for (const [file, source] of Object.entries(sources)) {
    const hash = digest(source);
    hashes[file] = hash;
    if (index.blobs[hash]) continue;
    const data = await zip(source);
    await atomic(blob(slug, hash), data);
    index.blobs[hash] = {bytes: data.length, media: file.endsWith('.json') ? mediaNames(source) : []};
  }
  return hashes;
}

async function atomic(file: string, data: string | Buffer) {
  const tmp = file + '.' + randomUUID() + '.tmp';
  await writeFile(tmp, data, {flag: 'wx', mode: 0o600});
  try { await rename(tmp, file); }
  catch (error) { await unlink(tmp).catch(() => {}); throw error; }
}

export async function readSources(slug: string, hashes: Sources) {
  const sources: Sources = {};
  for (const [file, hash] of Object.entries(validateSources(hashes, slug))) {
    const data = (await unzip(await bytes(blob(slug, hash)))).toString('utf8');
    if (digest(data) !== hash) throw new HttpError(409, 'Dữ liệu của mốc này bị hỏng.');
    sources[file] = data;
  }
  return sources;
}

function hashesOf(point: Saved) {
  return new Set([...Object.values(point.before), ...Object.values(point.after)]);
}

async function add(slug: string, index: Index, before: Sources, after: Sources, meta: Meta) {
  await directory(dir(slug), true);
  const files = diff(before, after).map(c => c.path);
  const script = 'projects/' + slug + '/script.json';
  const was = parseObject(before[script]), now = parseObject(after[script]);
  const approved = now?.status === 'approved' && isObj(now.approved) && typeof now.approved.hash === 'string'
    && (was?.status !== 'approved' || !isObj(was.approved) || was.approved.hash !== now.approved.hash);
  const point: Saved = {
    ...meta, id: meta.id ?? randomUUID(), at: meta.at ?? Date.now(), actor: meta.actor ?? 'creator',
    pinned: meta.pinned ?? false, approved: meta.approved ?? approved, files,
    projectId: await identity(slug), before: await storeSources(slug, index, before),
    after: await storeSources(slug, index, after), bytes: 0,
  };
  for (const hash of hashesOf(point)) point.bytes += index.blobs[hash].bytes;
  index.points.unshift(point);
  return point;
}

// Commit the new index before releasing any blobs. No retained restore point
// depends on an earlier delta or on an assistant conversation still existing.
export async function compact(slug: string, index: Index, keep = 100) {
  const projectId = await identity(slug);
  let ordinary = 0;
  index.points = index.points.filter(p => p.projectId !== projectId || protectedPoint(p) || ++ordinary <= keep);
  const live = new Set(index.points.flatMap(p => [...hashesOf(p)]));
  const expired = Object.keys(index.blobs).filter(hash => !live.has(hash));
  for (const hash of expired) delete index.blobs[hash];
  await directory(dir(slug), true);
  await atomic(indexFile(slug), JSON.stringify(index));
  for (const hash of expired) await unlink(blob(slug, hash)).catch(e => { if (!missing(e)) throw e; });
}

// Import the old per-chat snapshots once, retaining the original ids used in
// existing transcripts. Never remove the originals before the new index commits.
async function migrate(slug: string, index: Index) {
  const old: string[] = [];
  if (!await directory(path.join(chatDir(), 'checkpoints'))) return;
  for (const chat of (await readIndex()).filter(c => c.slug === slug)) {
    const folder = path.dirname(location(chat.id, slug, 'placeholder'));
    if (!await directory(folder)) continue;
    for (const id of await readdir(folder)) {
      if (!/^[a-zA-Z0-9_-]{1,128}$/.test(id)) continue;
      const origin = location(chat.id, slug, id);
      if (!await directory(origin)) continue;
      const after = await lstat(path.join(origin, 'after.json')).catch(e => { if (!missing(e)) throw e; });
      if (!after) continue;
      try {
        const before = await load(origin, slug, 'before');
        const saved = await load(origin, slug, 'after');
        await add(slug, index, before, saved, {id, at: after.mtimeMs, chatId: chat.id, actor: chat.engine, label: 'Lượt trợ lý'});
        old.push(origin);
      } catch (e) {
        // An old conversation may contain snapshots from a replaced project.
        if (!(e instanceof HttpError) || (e.status !== 404 && e.status !== 409)) throw e;
      }
    }
  }
  if (!old.length) return;
  index.points.sort((a, b) => b.at - a.at);
  await compact(slug, index);
  for (const origin of old) {
    await unlink(path.join(origin, 'before.json'));
    await unlink(path.join(origin, 'after.json'));
    await rmdir(origin).catch(() => {});
  }
}

// All index reads and mutations occur under the same project lock.
export async function readHistory(slug: string): Promise<Index> {
  if (await directory(dir(slug))) {
    const raw = await text(indexFile(slug)).catch(e => { if (!missing(e)) throw e; });
    if (raw !== undefined) return JSON.parse(raw);
  }
  const index: Index = {points: [], blobs: {}};
  await migrate(slug, index);
  return index;
}

export async function findPoint(slug: string, index: Index, id: string, chatId?: string) {
  const point = index.points.find(p => p.id === id && (!chatId || p.chatId === chatId));
  if (!point) throw notFound();
  if (point.projectId !== await identity(slug)) throw new HttpError(409, 'Dự án gốc đã bị xóa hoặc thay thế.');
  return point;
}

export async function savePoint(slug: string, before: Sources, after: Sources, meta: Meta) {
  const index = await readHistory(slug);
  const last = index.points[0];
  if (meta.group && !meta.approved && last?.group === meta.group && !protectedPoint(last)
    && last.projectId === await identity(slug) && Date.now() - last.at < 1000
    && Object.keys(before).length === Object.keys(last.after).length
    && Object.entries(before).every(([name, value]) => digest(value) === last.after[name])) {
    before = await readSources(slug, last.before);
    index.points.shift();
  }
  const point = await add(slug, index, before, after, meta);
  await compact(slug, index);
  return point;
}

export async function historyUsage(slug: string, index: Index) {
  const projectId = await identity(slug);
  const usage: HistoryUsage = {
    slug, ordinary: 0, ordinaryBytes: 0, protected: 0, protectedBytes: 0,
    indexBytes: (await lstat(indexFile(slug)).catch(e => { if (!missing(e)) throw e; }))?.size ?? 0,
  };
  const seen = new Set<string>();
  for (const protectedOnly of [true, false]) {
    for (const point of index.points) {
      if (point.projectId !== projectId || protectedPoint(point) !== protectedOnly) continue;
      usage[protectedOnly ? 'protected' : 'ordinary']++;
      for (const hash of hashesOf(point)) {
        if (seen.has(hash)) continue;
        seen.add(hash);
        usage[protectedOnly ? 'protectedBytes' : 'ordinaryBytes'] += index.blobs[hash].bytes;
      }
    }
  }
  return usage;
}
