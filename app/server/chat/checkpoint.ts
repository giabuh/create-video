import {isUtf8} from 'node:buffer';
import {randomUUID} from 'node:crypto';
import {constants, link, lstat, mkdir, open, readdir, rename, unlink, writeFile} from 'node:fs/promises';
import path from 'node:path';
import type {Checkpoint, RestoreResult, SourceChange} from '../../shared/checkpoint.ts';
import {repoRoot, SLUG_RE} from '../paths.ts';
import {HttpError, isObj} from '../routes/util.ts';
import {withSlugLock} from '../slugLock.ts';
import {chatDir} from './store.ts';

type Sources = Record<string, string>;

function location(chatId: string, slug: string, id: string) {
  const key = /^[a-zA-Z0-9_-]{1,128}$/;
  if (typeof slug !== 'string' || !SLUG_RE.test(slug) || ![chatId, id].every(s => typeof s === 'string' && key.test(s))) throw new HttpError(400, 'Mã mốc không hợp lệ.');
  return path.join(chatDir(), 'checkpoints', chatId, id);
}

function sourcePath(slug: string, name: string): boolean {
  if (name.split('/').some(part => !part || part.startsWith('.') || /[\\:\x00-\x1f]/.test(part))) return false;
  const project = `projects/${slug}/`;
  if (name.startsWith(project)) return /^(script\.json|storyboard\.json|[^/]+\.md)$/.test(name.slice(project.length)) && !name.endsWith('/CREDITS.md');
  return name.startsWith(`studio/src/videos/${slug}/`) && /\.(?:[jt]sx?|css|json|md)$/.test(name);
}

const unsafe = () => new HttpError(409, 'Đường dẫn không an toàn. Hãy kiểm tra liên kết tượng trưng trong dự án và lịch sử.');
const missing = (e: unknown) => (e as NodeJS.ErrnoException).code === 'ENOENT';

// Walk from the filesystem root, never using recursive mkdir through an unchecked parent.
async function directory(dir: string, create = false): Promise<boolean> {
  const absolute = path.resolve(dir);
  let parent = path.parse(absolute).root;
  for (const part of absolute.slice(parent.length).split(path.sep)) {
    parent = path.join(parent, part);
    let stat = await lstat(parent).catch(e => { if (!missing(e)) throw e; });
    if (!stat) {
      if (!create) return false;
      await mkdir(parent, {mode: 0o700}).catch(e => { if (e.code !== 'EEXIST') throw e; });
      stat = await lstat(parent);
    }
    if (!stat.isDirectory()) throw unsafe();
  }
  return true;
}

async function text(file: string): Promise<string> {
  const handle = await open(file, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK)
    .catch(e => { if (e.code === 'ELOOP') throw unsafe(); throw e; });
  try {
    const stat = await handle.stat();
    if (!stat.isFile() || stat.nlink !== 1) throw unsafe();
    const bytes = await handle.readFile();
    if (!isUtf8(bytes)) throw new HttpError(409, 'Tệp nguồn không phải văn bản UTF-8.');
    return bytes.toString('utf8');
  } finally { await handle.close(); }
}

async function capture(slug: string): Promise<Sources> {
  const sources: Sources = {};
  async function walk(dir: string, recursive: boolean) {
    const folder = path.join(repoRoot(), dir);
    if (!await directory(folder)) return;
    const entries = await readdir(folder, {withFileTypes: true});
    for (const entry of entries) {
      const name = dir + '/' + entry.name;
      if (entry.isSymbolicLink() && (recursive || sourcePath(slug, name))) throw unsafe();
      if (entry.isDirectory() && recursive && !entry.name.startsWith('.')) await walk(name, true);
      if (entry.isFile() && sourcePath(slug, name)) sources[name] = await text(path.join(repoRoot(), name));
    }
  }
  await walk(`projects/${slug}`, false);
  await walk(`studio/src/videos/${slug}`, true);
  return sources;
}

function diff(before: Sources, after: Sources): SourceChange[] {
  return [...new Set([...Object.keys(before), ...Object.keys(after)])].sort()
    .filter(name => before[name] !== after[name])
    .map(path => ({path, before: before[path] ?? null, after: after[path] ?? null}));
}

async function identity(slug:string){
  const dir=path.join(repoRoot(),'projects',slug);
  if(!await directory(dir))return null;
  const {dev,ino,birthtimeNs}=await lstat(dir,{bigint:true});
  return [dev,ino,birthtimeNs].join('-');
}

async function load(dir: string, slug: string, side: 'before' | 'after'): Promise<Sources> {
  if (!await directory(dir)) throw new HttpError(404, 'Không tìm thấy mốc này.');
  const raw = await text(path.join(dir, side + '.json')).catch(e => {
    if (missing(e)) throw new HttpError(404, 'Không tìm thấy mốc này.');
    throw e;
  });
  let data: unknown;
  try { data = JSON.parse(raw); } catch { throw unsafe(); }
  if (!isObj(data) || !isObj(data.sources)) throw unsafe();
  if (data.slug !== slug) throw new HttpError(404, 'Không tìm thấy mốc này.');
  if(data.projectId!==await identity(slug))throw new HttpError(409,'Dự án gốc đã bị xóa hoặc thay thế.');
  const sources: Sources = {};
  for (const [name, content] of Object.entries(data.sources)) {
    if (!sourcePath(slug, name) || typeof content !== 'string') throw unsafe();
    sources[name] = content;
  }
  return sources;
}

async function save(dir: string, slug: string, side: 'before' | 'after', sources: Sources) {
  await directory(dir, true);
  await writeFile(path.join(dir, side + '.json'), JSON.stringify({slug, sources,projectId:await identity(slug)}), {flag: 'wx', mode: 0o600}).catch(e => {
    if (e.code === 'EEXIST') throw new HttpError(409, 'Mốc này đã được lưu.');
    throw e;
  });
}

export async function beginCheckpoint(chatId: string, slug: string): Promise<string> {
  const id = randomUUID();
  await save(location(chatId, slug, id), slug, 'before', await capture(slug));
  return id;
}

export async function finishCheckpoint(chatId: string, slug: string, id: string): Promise<string[]> {
  const dir = location(chatId, slug, id);
  const before = await load(dir, slug, 'before');
  const after = await capture(slug);
  await save(dir, slug, 'after', after);
  return diff(before, after).map(change => change.path);
}

export async function getCheckpoint(chatId: string, slug: string, id: string): Promise<Checkpoint> {
  const dir = location(chatId, slug, id);
  const before = await load(dir, slug, 'before');
  const after = await load(dir, slug, 'after');
  return {id, slug, changes: diff(before, after)};
}

export async function restoreCheckpoint(chatId: string, slug: string, id: string, rewind: boolean): Promise<RestoreResult> {
  return withSlugLock(slug, () => restore(chatId, slug, id, rewind));
}

async function restore(chatId: string, slug: string, id: string, rewind: boolean): Promise<RestoreResult> {
  const dir = location(chatId, slug, id);
  const before = await load(dir, slug, 'before');
  const after = await load(dir, slug, 'after');
  const current = await capture(slug);
  const changes = diff(before, rewind === true ? current : after);
  const backupId = randomUUID();
  const backup = location(chatId, slug, backupId);
  const restored = {...current};
  for (const change of changes) {
    if ((current[change.path] ?? null) !== change.after) throw conflict(change.path);
    await verify(change);
    if (change.before === null) delete restored[change.path];
    else restored[change.path] = change.before;
  }

  // Persist both sides before touching source. The backup describes just this operation,
  // even if an unrelated file is edited while the restore runs.
  await save(backup, slug, 'before', current);
  await save(backup, slug, 'after', restored);
  const applied: SourceChange[] = [];
  try {
    for (const change of changes) {
      await replace(change);
      applied.push(change);
    }
  } catch (error) {
    for (const {path, before, after} of applied.reverse()) {
      await replace({path, before: after, after: before}).catch(() => {
        throw new HttpError(409, 'Không thể phục hồi đầy đủ. Đã lưu bản dự phòng ' + backupId);
      });
    }
    throw error;
  }
  return {backupId, files: changes.map(change => change.path)};
}

const conflict = (name: string) => new HttpError(409, 'Tệp đã thay đổi sau lượt này. Không thể hoàn tác ' + name);

async function verify(change: SourceChange) {
  const dest = path.join(repoRoot(), change.path);
  const exists = await directory(path.dirname(dest));
  const actual = exists ? await text(dest).catch(e => {
    if (missing(e)) return null;
    throw e;
  }) : null;
  if (actual !== change.after) throw conflict(change.path);
}

// Check again just before committing each file. Never truncate an existing inode.
async function replace(change: SourceChange) {
  const dest = path.join(repoRoot(), change.path);
  if (change.before === null) {
    await verify(change);
    return unlink(dest);
  }
  const parent = path.dirname(dest);
  await directory(parent, true);
  const temp = path.join(parent, randomUUID() + '.tmp');
  await writeFile(temp, change.before, {flag: 'wx'});
  try {
    await verify(change);
    if (change.after === null) await link(temp, dest);
    else await rename(temp, dest);
  } finally {
    await unlink(temp).catch(e => { if (!missing(e)) throw e; });
  }
}
