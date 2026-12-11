import {readdir} from 'node:fs/promises';
import {Hono} from 'hono';
import {safeJoin} from '../paths.ts';
import {readJson} from '../store.ts';
import type {SampleItem, SamplesResponse} from '../../shared/types.ts';
import {HttpError, isObj, readStoryboardOrNull} from './util.ts';

const animOf = (a: unknown): string | null => typeof a === 'string' ? a : isObj(a) && typeof a.type === 'string' ? a.type : null;

/** "group/name" -> number of projects whose storyboard uses it (transitions, layer enter/exit anims, motion components) */
async function usesMap(): Promise<Map<string, number>> {
  const dirs = (await readdir(safeJoin('projects'), {withFileTypes: true}).catch(() => [])).filter(d => d.isDirectory());
  const sbs = await Promise.all(dirs.map(d => readStoryboardOrNull(d.name)));
  const uses = new Map<string, number>();
  for (const sb of sbs) {
    if (!sb || !Array.isArray(sb.data.scenes)) continue;
    const keys = new Set<string>();
    const layer = (m: unknown) => {
      if (!isObj(m)) return;
      if (typeof m.component === 'string') keys.add(`motion/${m.component}`);
      for (const a of [m.enter, m.exit]) { const t = animOf(a); if (t) keys.add(`anim/${t}`); }
    };
    for (const sc of sb.data.scenes) {
      if (!isObj(sc)) continue;
      for (const t of [sc.transition, sc.mediaTransition]) if (typeof t === 'string') keys.add(`transition/${t}`);
      if (Array.isArray(sc.motion)) sc.motion.forEach(layer);
    }
    if (Array.isArray(sb.data.motion)) sb.data.motion.forEach(layer);
    for (const k of keys) uses.set(k, (uses.get(k) ?? 0) + 1);
  }
  return uses;
}

export function samplesRoutes(): Hono {
  const app = new Hono();
  app.get('/samples', async c => {
    const raw = await readJson<unknown>(safeJoin('samples', 'index.json')).then(v => v.data).catch((e: NodeJS.ErrnoException) => {
      if (e.code === 'ENOENT') return null;
      throw new HttpError(500, 'samples/index.json không đọc được');
    });
    if (raw === null) return c.json({items: [], missing: true} satisfies SamplesResponse);
    if (!isObj(raw) || !Array.isArray(raw.items)) throw new HttpError(500, 'samples/index.json sai định dạng');
    const uses = await usesMap();
    const items = (raw.items as Omit<SampleItem, 'uses'>[]).map(i => ({...i, uses: uses.get(`${i.group}/${i.name}`) ?? 0}));
    return c.json({items} satisfies SamplesResponse);
  });
  return app;
}
