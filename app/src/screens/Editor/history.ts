import type {Storyboard} from '../../../shared/types.ts';

/** Bounded undo/redo of whole-storyboard snapshots. A burst of edits with the same key (one field of one scene) within `gap` ms is one step. */
export function createHistory(limit = 50, gap = 1000, now: () => number = Date.now) {
  let past: Storyboard[] = [];
  let future: Storyboard[] = [];
  let lastKey: string | undefined;
  let lastAt = 0;
  return {
    push(sb: Storyboard, key?: string): void {
      const t = now();
      const burst = key !== undefined && key === lastKey && t - lastAt < gap;
      lastKey = key; lastAt = t;
      future = [];
      if (burst) return;
      past = [...past, sb].slice(-limit);
    },
    undo(current: Storyboard): Storyboard | null {
      const prev = past.at(-1);
      if (!prev) return null;
      past = past.slice(0, -1); future = [...future, current]; lastKey = undefined;
      return prev;
    },
    redo(current: Storyboard): Storyboard | null {
      const next = future.at(-1);
      if (!next) return null;
      future = future.slice(0, -1); past = [...past, current].slice(-limit); lastKey = undefined;
      return next;
    },
    clearRedo(): void { future = []; },
  };
}

/** "<sceneId>.<field>" when exactly one field of one scene changed (same scene list otherwise), else undefined. */
export function editKey(a: Storyboard, b: Storyboard): string | undefined {
  if (a.scenes.length !== b.scenes.length || a.scenes.some((s, i) => s.id !== b.scenes[i].id)) return undefined;
  if ((Object.keys(a) as (keyof Storyboard)[]).some((k) => k !== 'scenes' && a[k] !== b[k]) || Object.keys(a).length !== Object.keys(b).length) return undefined;
  const changed = a.scenes.map((s, i) => [s, b.scenes[i]] as const).filter(([x, y]) => x !== y);
  if (changed.length !== 1) return undefined;
  const [x, y] = changed[0] as unknown as [Record<string, unknown>, Record<string, unknown>];
  const keys = [...new Set([...Object.keys(x), ...Object.keys(y)])].filter((k) => x[k] !== y[k]);
  return keys.length === 1 ? `${y.id}.${keys[0]}` : undefined;
}
