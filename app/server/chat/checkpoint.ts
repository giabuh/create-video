import {randomUUID} from 'node:crypto';
import {rmdir, stat, unlink, writeFile} from 'node:fs/promises';
import path from 'node:path';
import type {Checkpoint, RestoreResult, SourceChange} from '../../shared/checkpoint.ts';
import type {HistoryDetail, HistoryPoint} from '../../shared/history.ts';
import type {Engine} from '../../shared/types.ts';
import {safeJoin} from '../paths.ts';
import {HttpError} from '../routes/util.ts';
import {withSlugLock} from '../slugLock.ts';
import {compare, type Sources} from './historyParts.ts';
import {capture, conflict, diff, directory, identity, load, location, replace, verify} from './historySources.ts';
import {compact, findPoint, mediaNames, readHistory, readSources, savePoint, type Meta} from './historyStore.ts';

// The caller holds the project lock across both source captures and the write.
// A rejected edit (e.g. stale base revision) must never create a restore point.
export async function recordEdit<T>(slug: string, meta: Meta, edit: () => Promise<T>): Promise<T> {
  const before = await capture(slug);
  const value = await edit();
  const after = await capture(slug);
  if (diff(before, after).length || meta.approved || meta.pinned) {
    if (meta.group === 'storyboard') {
      const {parts} = compare(before, after);
      meta = {...meta, group: parts.length === 1 ? parts[0].typingKey : undefined};
    }
    await savePoint(slug, before, after, meta);
  }
  return value;
}

export async function beginCheckpoint(chatId: string, slug: string): Promise<string> {
  const id = randomUUID();
  const dir = location(chatId, slug, id);
  const sources = await capture(slug);
  await directory(dir, true);
  await writeFile(path.join(dir, 'before.json'), JSON.stringify({slug, sources, projectId: await identity(slug)}), {flag: 'wx', mode: 0o600});
  return id;
}

export async function finishCheckpoint(chatId: string, slug: string, id: string, actor: Engine | 'assistant' = 'assistant'): Promise<string[]> {
  const dir = location(chatId, slug, id);
  return withSlugLock(slug, async () => {
    const index = await readHistory(slug);
    if (index.points.some(p => p.id === id)) throw new HttpError(409, 'Mốc này đã được lưu.');
    const before = await load(dir, slug, 'before');
    const after = await capture(slug);
    const point = await savePoint(slug, before, after, {id, chatId, actor, label: 'Lượt trợ lý'});
    await unlink(path.join(dir, 'before.json'));
    await rmdir(dir).catch(() => {});
    return point.files;
  });
}

async function chatPair(chatId: string, slug: string, id: string) {
  location(chatId, slug, id);
  const point = await findPoint(slug, await readHistory(slug), id, chatId);
  return {before: await readSources(slug, point.before), after: await readSources(slug, point.after)};
}

export async function getCheckpoint(chatId: string, slug: string, id: string): Promise<Checkpoint> {
  return withSlugLock(slug, async () => {
    const {before, after} = await chatPair(chatId, slug, id);
    return {id, slug, changes: diff(before, after)};
  });
}

export async function restoreCheckpoint(chatId: string, slug: string, id: string, rewind: boolean): Promise<RestoreResult> {
  return withSlugLock(slug, async () => {
    const {before, after} = await chatPair(chatId, slug, id);
    const current = await capture(slug);
    return restore(slug, current, diff(before, rewind === true ? current : after), chatId);
  });
}

// Project routes already hold the lock. Metadata is intentionally separate from
// comparisons, so browsing the list never inflates a script or scene component.
export async function listHistory(slug: string): Promise<HistoryPoint[]> {
  const index = await readHistory(slug);
  const projectId = await identity(slug);
  return index.points.filter(p => p.projectId === projectId).map(({id, at, actor, label, files, pinned, approved, bytes}) =>
    ({id, at, actor, label, files, pinned, approved, bytes}));
}

export async function pinHistory(slug: string, id: string, pinned: boolean) {
  const index = await readHistory(slug);
  const point = await findPoint(slug, index, id);
  point.pinned = pinned;
  await compact(slug, index);
}

async function targetOf(slug: string, id: string, side: 'before' | 'after') {
  const point = await findPoint(slug, await readHistory(slug), id);
  return readSources(slug, point[side]);
}

export async function historyDetail(slug: string, id: string, side: 'before' | 'after'): Promise<HistoryDetail> {
  const target = await targetOf(slug, id, side);
  const {parts} = compare(await capture(slug), target);
  const refs = mediaNames(target['projects/' + slug + '/storyboard.json'] ?? '');
  const missing = [];
  for (const name of refs) {
    if (/[\\/\0]/.test(name)) continue;
    const found = await Promise.all((['library', 'music', 'sfx'] as const).map(key =>
      stat(safeJoin(key, name)).then(info => info.isFile(), () => false)));
    if (!found.some(Boolean)) missing.push(name);
  }
  return {parts: parts.map(({id, label, current, saved}) => ({id, label, current, saved})), missing};
}

export async function restoreHistory(slug: string, id: string, side: 'before' | 'after', selected: string[]) {
  const target = await targetOf(slug, id, side);
  const current = await capture(slug);
  const {parts, result} = compare(current, target);
  const choices = parts.filter(p => selected.includes(p.id));
  if (!choices.length || choices.length !== selected.length) throw new HttpError(409, 'Nội dung vừa thay đổi. Hãy tải lại để so sánh trước khi khôi phục.');
  for (const part of choices) part.apply();
  return restore(slug, current, diff(result, current));
}

async function restore(slug: string, current: Sources, changes: SourceChange[], chatId?: string): Promise<RestoreResult> {
  const backupId = randomUUID();
  const restored = {...current};
  for (const change of changes) {
    if ((current[change.path] ?? null) !== change.after) throw conflict(change.path);
    await verify(change);
    if (change.before === null) delete restored[change.path];
    else restored[change.path] = change.before;
  }

  // Persist both sides before touching source. The backup describes just this operation,
  // even if an unrelated file is edited while the restore runs.
  await savePoint(slug, current, restored, {id: backupId, chatId, label: 'Khôi phục', approved: false});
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
