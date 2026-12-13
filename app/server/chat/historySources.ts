import {isUtf8} from 'node:buffer';
import {randomUUID} from 'node:crypto';
import {constants, link, lstat, mkdir, open, readdir, rename, unlink, writeFile} from 'node:fs/promises';
import path from 'node:path';
import type {SourceChange} from '../../shared/checkpoint.ts';
import {repoRoot, SLUG_RE} from '../paths.ts';
import {HttpError, isObj} from '../routes/util.ts';
import {chatDir} from './store.ts';

import type {Sources} from './historyParts.ts';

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

async function bytes(file: string) {
  const handle = await open(file, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK)
    .catch(e => { if (e.code === 'ELOOP') throw unsafe(); throw e; });
  try {
    const stat = await handle.stat();
    if (!stat.isFile() || stat.nlink !== 1) throw unsafe();
    return await handle.readFile();
  } finally { await handle.close(); }
}

async function text(file: string): Promise<string> {
  const data = await bytes(file);
  if (!isUtf8(data)) throw new HttpError(409, 'Tệp nguồn không phải văn bản UTF-8.');
  return data.toString('utf8');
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
  return validateSources(data.sources, slug);
}

function validateSources(value: unknown, slug: string): Sources {
  if (!isObj(value)) throw unsafe();
  const sources: Sources = {};
  for (const [name, content] of Object.entries(value)) {
    if (!sourcePath(slug, name) || typeof content !== 'string') throw unsafe();
    sources[name] = content;
  }
  return sources;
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

export {location, unsafe, missing, directory, text, bytes, capture, diff, identity, load, validateSources, conflict, verify, replace};
