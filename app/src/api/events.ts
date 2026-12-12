import {useEffect, useSyncExternalStore} from 'react';
import {useQueryClient} from '@tanstack/react-query';
import type {Job, ServerEvent, WorkerStatus} from '../../shared/types.ts';
import {toast} from '../ui/index.ts';
import {onChatEvent, resetChatDrafts} from './chat.ts';
import {api} from './client.ts';
import {driveToast} from './driveToasts.ts';
import {qk} from './hooks.ts';
import {checkStoryboardFile} from './validation.ts';

type Connection = 'open' | 'connecting' | 'lost';

// Module-level stores: SSE events outlive any one screen.
let jobs = new Map<string, Job>();
let jobList: Job[] = [];
let worker: WorkerStatus = {state: 'idle', device: null, error: null};
let connection: Connection = 'connecting';
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());
const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
const setJobs = () => {
  jobList = [...jobs.values()].sort((a, b) => (b.startedAt ?? b.endedAt ?? Infinity) - (a.startedAt ?? a.endedAt ?? Infinity)).slice(0, 50);
  emit();
};

/** Forget a job the server no longer knows (e.g. the API restarted mid-render). */
export const dropJob = (id: string): void => { if (jobs.delete(id)) { jobs = new Map(jobs); setJobs(); } };
export const useJobs = (): Job[] => useSyncExternalStore(subscribe, () => jobList);
/** Ids of a project's finished voice/render jobs, joined: a primitive, so subscribers re-render only when one finishes (not on every progress tick). */
export const useDoneJobIds = (slug: string): string =>
  useSyncExternalStore(subscribe, () => jobList.filter((j) => j.project === slug && (j.kind === 'voice' || j.kind === 'render') && j.state === 'done').map((j) => j.id).join(','));
export const useWorkerStatus = (): WorkerStatus => useSyncExternalStore(subscribe, () => worker);
export const useConnection = (): Connection => useSyncExternalStore(subscribe, () => connection);

// Toast actions navigate through the router, which App registers (events.ts cannot import it).
let navigate: (to: string) => void = (to) => location.assign(to);
export const setNavigate = (fn: (to: string) => void): void => { navigate = fn; };

// Render chunks/temp files and TTS audio never feed the project queries (detail/summary read storyboard, timings, render-props, meta and reel-v*.mp4; prepare rewrites timings after audio).
const NOISE = /(\.tmp(\.|$)|\.(aac|ts|wav)$|\.words\.json$)/;

/** Maps a changed repo-relative path to the query keys it affects. */
export function keysForPath(path: string): (readonly unknown[])[] {
  const p = path.split('/');
  switch (p[0]) {
    case 'projects': {
      if (!p[1]) return [qk.projects];
      if (NOISE.test(path)) return [];
      const progress = qk.workflow(p[1]);
      if (p[2] === 'workflow.json') return [progress];
      if (p[2] === 'script.json') return [qk.script(p[1]), progress];
      return [qk.project(p[1]), qk.projects, progress];
    }
    case 'library': return [qk.library];
    case 'music': return [qk.music];
    case 'sfx': return [qk.sfx];
    case 'brands': return [qk.brands];
    case 'config.json': return [qk.config, qk.voices, ['workflow']];
    case 'voices': return [p[1] === 'tries' ? qk.tries : qk.voices];
    case 'studio': return p[2] === 'videos' && p[3] ? [qk.templates, qk.workflow(p[3])] : p[1] === 'src' ? [qk.templates] : [];
    default: return [];
  }
}

// Production build (`npm start`): `vite build --watch` rebuilds after studio/src edits. Wait for the new bundle, then offer a
// reload; never reload by itself, an unsaved storyboard edit would be lost.
const bundleSrc = (html: string) => /<script[^>]+src="([^"]*\/assets\/index-[^"]+\.js)"/.exec(html)?.[1];
let awaitingBuild = false;
async function offerReloadOnNewBuild(): Promise<void> {
  if (awaitingBuild) return;
  awaitingBuild = true;
  const mine = bundleSrc(document.documentElement.outerHTML);
  try {
    for (let i = 0; i < 60; i++) { // a failed build never changes the bundle: give up after a minute
      await new Promise((r) => setTimeout(r, 1000));
      const next = bundleSrc(await fetch('/', {cache: 'no-store'}).then((r) => r.text()).catch(() => ''));
      if (next && next !== mine) {
        toast({title: 'Giao diện vừa được cập nhật', description: 'Tải lại để xem motion mới.', duration: 60_000, action: {label: 'Tải lại', onClick: () => location.reload()}});
        return;
      }
    }
  } finally { awaitingBuild = false; }
}

const TERMINAL = new Set(['done', 'failed', 'cancelled']);
/** Queued or running. */
export const isLive = (j: Job): boolean => !TERMINAL.has(j.state);

/** Server snapshot wins. Local live jobs it no longer lists are dropped; local finished ones stay. `finished` = jobs that ended while we were away. */
export function mergeJobs(local: Map<string, Job>, snapshot: Job[]): {next: Map<string, Job>; finished: {job: Job; prev: Job}[]} {
  const next = new Map(snapshot.map((j) => [j.id, j] as const));
  const finished: {job: Job; prev: Job}[] = [];
  for (const [id, prev] of local) {
    const job = next.get(id);
    if (!job) { if (TERMINAL.has(prev.state)) next.set(id, prev); }
    else if (!TERMINAL.has(prev.state) && TERMINAL.has(job.state)) finished.push({job, prev});
  }
  return {next, finished};
}
/** Per-scene TTS warnings (pipeline `warnings`) ride in the voice job's result; show them with the success toast. */
export function voiceToast(r: Record<string, unknown>): {title: string; description?: string; tone: 'success'; duration?: number} {
  const w = Array.isArray(r.warnings) ? r.warnings.filter((x): x is string => typeof x === 'string') : [];
  return w.length ? {title: 'Đã tạo giọng, nhưng có cảnh cần nghe lại', description: w.join('\n'), tone: 'success', duration: 12000} : {title: 'Đã tạo giọng', tone: 'success'};
}
function toastFinished(job: Job, prev: Job | undefined) {
  if (!TERMINAL.has(job.state) || (prev && TERMINAL.has(prev.state))) return;
  const d = driveToast(job);
  if (d) return toast({title: d.title, description: d.description, tone: d.tone,
    action: {label: d.to.endsWith('/renders') ? 'Xem bản' : 'Xem', onClick: () => navigate(d.to)}});
  if (job.state === 'failed') return toast({title: `${job.label} — thất bại`, description: [job.error, ...job.log.slice(-20)].filter(Boolean).join('\n'), tone: 'error'});
  if (job.state !== 'done') return;
  const r = job.result ?? {};
  if (job.kind === 'render') {
    const version = typeof r.version === 'string' ? r.version : null;
    const slug = job.project ? encodeURIComponent(job.project) : null;
    toast({title: 'Render xong', description: version ?? undefined, tone: 'success',
      action: slug ? {label: 'Xem', onClick: () => navigate(`/p/${slug}/renders`)} : undefined,
      download: slug && version ? {label: 'Tải về', href: `/projects/${slug}/${encodeURIComponent(version)}.mp4`} : undefined});
  } else if (job.kind === 'voice') toast(voiceToast(r));
  else if (job.kind === 'ingest') toast({title: `Đã nhập ${Array.isArray(r.added) ? r.added.length : 0} file`, tone: 'success'});
}

function onEvent(ev: ServerEvent, onChanged: (path: string) => void) {
  if (ev.type === 'changed') onChanged(ev.path);
  else if (ev.type === 'job') {
    const prev = jobs.get(ev.job.id);
    jobs = new Map(jobs).set(ev.job.id, ev.job);
    setJobs();
    toastFinished(ev.job, prev);
  } else if (ev.type === 'worker') {
    worker = ev.status;
    emit();
  }
}

export function useServerEvents(): void {
  const qc = useQueryClient();
  useEffect(() => {
    let es: EventSource | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let delay = 1000;
    let everOpened = false;
    let stopped = false;
    const pending = new Map<string, readonly unknown[]>();
    let flushTimer: ReturnType<typeof setTimeout> | undefined;
    const onChanged = (path: string) => { // coalesce bursts of file events into one invalidation
      if (import.meta.env.PROD && path.startsWith('studio/src/')) void offerReloadOnNewBuild();
      const sb = /^projects\/([^/]+)\/storyboard\.json$/.exec(path);
      if (sb) checkStoryboardFile(sb[1]);
      keysForPath(path).forEach((k) => pending.set(JSON.stringify(k), k));
      flushTimer ??= setTimeout(() => {
        flushTimer = undefined;
        const keys = [...pending.values()]; pending.clear();
        keys.forEach((queryKey) => void qc.invalidateQueries({queryKey}));
      }, 60);
    };

    const seed = async () => { // known jobs are seeded without toasts: only live transitions toast
      const [list, health] = await Promise.all([api<Job[]>('/jobs'), api<{worker: WorkerStatus}>('/health')]).catch(() => [null, null] as const);
      if (list) {
        const m = mergeJobs(jobs, list);
        jobs = m.next; setJobs();
        m.finished.forEach(({job, prev}) => toastFinished(job, prev));
      }
      if (health) { worker = health.worker; emit(); }
    };

    const connect = () => {
      if (stopped) return;
      es = new EventSource('/api/events');
      es.onopen = () => {
        delay = 1000;
        const reconnected = everOpened;
        everOpened = true;
        connection = 'open';
        emit();
        void seed();
        if (reconnected) { resetChatDrafts(); void qc.invalidateQueries(); } // anything may have changed while we were away
      };
      es.onmessage = (m) => {
        try {
          const ev = JSON.parse(m.data) as ServerEvent;
          if (ev.type === 'chat' || ev.type === 'chatBusy' || ev.type==='chatChanged') onChatEvent(ev, qc);
          else onEvent(ev, onChanged);
        } catch { /* ignore malformed frame */ }
      };
      es.onerror = () => {
        es?.close();
        connection = 'lost';
        emit();
        timer = setTimeout(connect, delay);
        delay = Math.min(delay * 2, 10_000);
      };
    };
    connect();
    return () => { stopped = true; es?.close(); clearTimeout(timer); clearTimeout(flushTimer); };
  }, [qc]);
}
