import type {Context} from 'hono';
import type {EventBus} from '../events.ts';
import type {ChatService} from '../chat/service.ts';
import type {JobQueue} from '../jobs.ts';
import type {VoiceWorker} from '../voiceWorker.ts';
import {readdir, stat} from 'node:fs/promises';
import path from 'node:path';
import {PathError, SLUG_RE, repoRoot, safeJoin} from '../paths.ts';
import {readJson} from '../store.ts';
import {readMeta} from '../versions.ts';
import type {Config, Storyboard} from '../../shared/types.ts';

export type WorkerLike = Pick<VoiceWorker, 'request' | 'status' | 'start' | 'stop'>;
export type Deps = {bus: EventBus; jobs: JobQueue; worker: WorkerLike; ports: number[]; chat: ChatService};

export class HttpError extends Error {
  status: number; details?: unknown;
  constructor(status: number, message: string, details?: unknown) { super(message); this.status = status; this.details = details; }
}

export const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

export async function bodyOf(c: Context): Promise<Record<string, unknown>> {
  const b: unknown = await c.req.json().catch(() => { throw new HttpError(400, 'malformed JSON'); });
  if (!isObj(b)) throw new HttpError(400, 'body must be a JSON object');
  return b;
}
export function mtimeField(v: unknown): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) throw new HttpError(400, 'baseMtime must be a number');
  return v;
}

export function slugParam(s: string, what = 'slug'): string {
  if (!SLUG_RE.test(s)) throw new HttpError(400, `bad ${what}`);
  return s;
}
export async function projectSlugs(): Promise<string[]> {
  const entries = await readdir(safeJoin('projects'), {withFileTypes: true}).catch(e => {
    if (e.code === 'ENOENT') return [];
    throw e;
  });
  return entries.filter(d => d.isDirectory() && SLUG_RE.test(d.name)).map(d => d.name);
}

export async function needProject(slug: string): Promise<void> {
  slugParam(slug, 'project');
  await stat(safeJoin('projects', slug, 'storyboard.json')).catch(() => { throw new HttpError(404, 'project not found'); });
}
/** A single path segment that is not hidden: used for library file names. */
export function plainName(s: string): string {
  if (!s || /[\\/\0]/.test(s) || s.startsWith('.')) throw new PathError(`bad name: ${JSON.stringify(s)}`);
  return s;
}
export const ingestBusy = (jobs: JobQueue): boolean => jobs.hasLive(j => j.kind === 'ingest');
export const readConfigV = () => readJson<Config>(path.join(repoRoot(), 'config.json'));
export const readStoryboard = (slug: string) => readJson<Storyboard>(safeJoin('projects', slug, 'storyboard.json'));
export const readStoryboardOrNull = (slug: string) => readStoryboard(slug).catch(() => null);
export const readConfig = async (): Promise<Config> => (await readConfigV()).data;
/** Mutating routes call this: a project being deleted is read-only. */
export async function needEditable(slug: string): Promise<void> {
  if ((await readMeta(slug)).data.deleting) throw new HttpError(423, 'Dự án đang được xoá');
}
