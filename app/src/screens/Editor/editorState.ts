import type {RenderProps, SceneSpec, Storyboard} from '../../../shared/types.ts';

/** "s<N>" with N = max numeric suffix over existing ids + 1. */
export function newSceneId(scenes: SceneSpec[]): string {
  const max = scenes.reduce((m, s) => Math.max(m, Number(/(\d+)\D*$/.exec(s.id)?.[1] ?? 0)), 0);
  return `s${max + 1}`;
}

const insertAfter = (sb: Storyboard, afterIndex: number | null, scene: SceneSpec): Storyboard => {
  const at = afterIndex === null ? sb.scenes.length : afterIndex + 1;
  return {...sb, scenes: [...sb.scenes.slice(0, at), scene, ...sb.scenes.slice(at)]};
};

export function addScene(sb: Storyboard, afterIndex: number | null): {sb: Storyboard; id: string} {
  const id = newSceneId(sb.scenes);
  return {sb: insertAfter(sb, afterIndex, {id, say: '', caption: ''}), id};
}

export function duplicateScene(sb: Storyboard, id: string): {sb: Storyboard; id: string} {
  const i = sb.scenes.findIndex((s) => s.id === id);
  if (i < 0) return {sb, id};
  const nid = newSceneId(sb.scenes);
  return {sb: insertAfter(sb, i, {...structuredClone(sb.scenes[i]), id: nid}), id: nid};
}

/** Swap a scene with its neighbour; same object when the id is unknown or already at the edge. */
export function moveScene(sb: Storyboard, id: string, dir: -1 | 1): Storyboard {
  const i = sb.scenes.findIndex((s) => s.id === id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= sb.scenes.length) return sb;
  const scenes = [...sb.scenes];
  [scenes[i], scenes[j]] = [scenes[j], scenes[i]];
  return {...sb, scenes};
}

/** Filmstrip label: the first 4 words of what is said, else the id. */
export const sceneLabel = (s: SceneSpec): string => s.say?.trim().split(/\s+/).slice(0, 4).join(' ') || s.id;

export const removeScene = (sb: Storyboard, id: string): Storyboard => ({...sb, scenes: sb.scenes.filter((s) => s.id !== id)});

export function updateScene(sb: Storyboard, id: string, patch: Partial<SceneSpec>): Storyboard {
  return {...sb, scenes: sb.scenes.map((s) => {
    if (s.id !== id) return s;
    const next: Record<string, unknown> = {...s, ...patch};
    for (const k of Object.keys(next)) if (next[k] === undefined) delete next[k];
    return next as SceneSpec;
  })};
}

export const sceneKind = (s: SceneSpec): 'real' | 'motion' | 'other' => (s.media?.length ? 'real' : s.motion?.length ? 'motion' : 'other');

/** [start, end] seconds of a scene, or of the CTA ('cta') which follows the last scene. */
export function sceneRange(props: RenderProps | null, id: string): [number, number] | null {
  if (!props) return null;
  if (id === 'cta') {
    const last = props.scenes.at(-1);
    return props.cta && last ? [last.start + last.duration, last.start + last.duration + props.cta.duration] : null;
  }
  const s = props.scenes.find((x) => x.id === id);
  return s ? [s.start, s.start + s.duration] : null;
}
export const sceneStart = (props: RenderProps | null, id: string): number | null => sceneRange(props, id)?.[0] ?? null;

/** Adopt a refetched server storyboard only if it is newer than our base and nothing local is pending. */
export const shouldAdopt = (o: {serverMtime: number; baseMtime: number; dirty: boolean; saving: boolean}): boolean =>
  o.serverMtime > o.baseMtime && !o.dirty && !o.saving;

/** Preview errors look like "s2: message"; returns the scene-id -> messages map. */
export function errorsByScene(errors: string[], ids: string[]): Map<string, string[]> {
  const m = new Map<string, string[]>();
  for (const e of errors) {
    const id = /^([^:\s]+):/.exec(e)?.[1];
    if (id && ids.includes(id)) m.set(id, [...(m.get(id) ?? []), e]);
  }
  return m;
}
