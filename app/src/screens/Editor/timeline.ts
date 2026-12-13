import {moveHit, type SoundTarget} from './soundTimeline.ts';
import type {SoundCue} from '../../../../studio/src/types.ts';
import type {Config, Json, MotionSpec, RenderProps, SceneSpec, Storyboard} from '../../../shared/types.ts';
import {updateScene} from './editorState.ts';

export type LayerTarget = {kind: 'layer'; scene?: string; index: number};
export type ShotTarget = {kind: 'shot'; scene: string; index: number};
export type Selection = SoundTarget | ShotTarget | {kind: 'media' | 'text' | 'voice'; scene: string} | {kind: 'music'} | LayerTarget;
export type Span = {start: number; duration: number};
export type Clip = Span & {
  id: string; label: string; target: Selection;
  cue?: SoundCue;
  shotDurations?: number[];
  resize?: {min: number; max: number}; move?: {min: number; max: number};
};
export type Note = {scene?: string; at?: number; until?: number; text: string};

export const seconds = (value: number) => Math.round(value * 1000) / 1000;
const clamp = (value: number, min: number, max: number) => seconds(Math.max(min, Math.min(value, max)));

export function sceneVoice(sb: Storyboard, sc: SceneSpec, config?: Config) {
  const template = config?.templates?.[sb.template ?? config.defaults.template];
  const name = sc.voice ?? sb.voice ?? (template?.defaults as Json)?.voice ?? config?.defaults.voice;
  const tts = {...config?.tts, ...template?.tts as Json, ...config?.voices[String(name)],
    ...(template?.voices as Record<string, Json>)?.[String(name)], ...sb.tts, ...sc.tts};
  return {pause: Number(sc.pauseAfter ?? tts.pauseAfter ?? 0), speed: Number(tts.speed ?? 1)};
}

/** The spoken take owns its length. Only the silence after it can be stretched. */
export function sceneClip(sc: SceneSpec, timing: Span & {voice?: {duration: number} | null}, pause: number): Clip {
  const min = sc.say ? seconds(timing.voice?.duration ?? Math.max(.05, timing.duration - pause)) : .05;
  return {
    id: 'scene-' + sc.id, target: {kind: 'media', scene: sc.id}, label: sc.id,
    start: timing.start, duration: timing.duration, resize: {min, max: Infinity},
  };
}

export function layerClip(target: LayerTarget, layer: MotionSpec, timing: Span, parent: Span): Clip {
  const anchored = layer.at || layer.until || typeof layer.start === 'object' || layer.end !== undefined;
  const start = seconds(parent.start + timing.start);
  return {
    id: JSON.stringify(target), label: layer.component, target, start, duration: timing.duration,
    ...(!anchored && timing.duration >= .05 ? {
      move: {min: parent.start, max: parent.start + parent.duration - timing.duration},
      resize: {min: .05, max: parent.duration - timing.start},
    } : {}),
  };
}

/** Moving an internal cut borrows time from the adjacent shot. The last shot fills the remaining narration. */
export function footageClips(scene: RenderProps['scenes'][number]): Clip[] {
  if (scene.layout === 'collage') return [];
  const durations = scene.media.map(m => seconds(m.duration));
  return scene.media.map((m,index) => {
    const next = scene.media[index+1];
    return {id: 'shot-'+scene.id+'-'+index, label:m.src.replace(/^library\//,''),
      target: {kind:'shot', scene:scene.id, index}, start:seconds(scene.start+m.start),
      duration:m.duration, shotDurations:durations,
      ...(next && m.duration + next.duration >= .1 ? {resize:{min:.05,max:seconds(m.duration+next.duration-.05)}} : {})};
  });
}

export function dragSpan(clip: Clip, action: 'move' | 'resize', delta: number): Span {
  const {start, duration, move, resize} = clip;
  if (action === 'move' && move) return {start: clamp(start + delta, move.min, move.max), duration};
  if (action === 'resize' && resize) return {start, duration: clamp(duration + delta, resize.min, resize.max)};
  return {start, duration};
}

export function patchLayer(sb: Storyboard, target: LayerTarget, patch: Partial<MotionSpec>): Storyboard {
  const owner = target.scene === undefined ? sb : sb.scenes.find(s => s.id === target.scene);
  if (!owner?.motion?.[target.index]) return sb;
  const motion = owner.motion.map((item, i) => i === target.index ? {...item, ...patch} : item);
  return target.scene === undefined ? {...sb, motion} : updateScene(sb, target.scene, {motion});
}

/** A completed drag is one undoable storyboard update, regardless of the number of pointer events. */
export function retime(sb: Storyboard, clip: Clip, action: 'move' | 'resize', delta: number): Storyboard {
  const next = dragSpan(clip, action, delta);
  if (next.start === clip.start && next.duration === clip.duration) return sb;
  const {target} = clip;
  if (target.kind === 'sfx' && clip.cue) return moveHit(sb,clip.cue,next.start);
  if (target.kind === 'media' && clip.resize) {
    const scene = sb.scenes.find(s => s.id === target.scene);
    if (!scene) return sb;
    return updateScene(sb, scene.id, scene.say ? {pauseAfter: seconds(next.duration - clip.resize.min)} : {duration: next.duration});
  }
  if (target.kind === 'shot' && clip.shotDurations && action === 'resize') {
    const scene = sb.scenes.find(s => s.id === target.scene);
    const durations = [...clip.shotDurations];
    if (!scene?.media || scene.media.length !== durations.length || !scene.media[target.index+1]) return sb;
    durations[target.index+1] = seconds(durations[target.index+1]+clip.duration-next.duration);
    durations[target.index] = next.duration;
    const media = scene.media.map((m,i) => ({...m, duration:i === durations.length-1 ? undefined : durations[i]}));
    return updateScene(sb,scene.id,{media});
  }
  if (target.kind === 'layer') return patchLayer(sb, target, action === 'resize' ? {duration: next.duration} : {
    start: seconds(next.start - clip.move!.min), duration: next.duration,
  });
  return sb;
}

export function feedbackRange(note: Note, props: RenderProps): Span | null {
  const scene = props.scenes.find(s => s.id === note.scene);
  const start = note.at ?? scene?.start ?? (note.scene === 'cta' && props.cta ? props.totalSeconds - props.cta.duration : undefined);
  if (start === undefined || start < 0 || start >= props.totalSeconds) return null;
  const end = note.until ?? (note.at === undefined ? start + (scene?.duration ?? props.cta?.duration ?? 0) : start);
  return {start, duration: Math.max(0, Math.min(props.totalSeconds, end) - start)};
}

/** Reuse rows for non-overlapping clips. Overlapping layers stay individually selectable. */
export function lanes<T extends Span>(clips: T[]): T[][] {
  const rows: T[][] = [];
  for (const clip of clips.toSorted((a, b) => a.start - b.start)) {
    const row = rows.find(items => {
      const last = items[items.length - 1];
      return seconds(last.start + last.duration) <= clip.start;
    });
    if (row) row.push(clip);
    else rows.push([clip]);
  }
  return rows;
}
