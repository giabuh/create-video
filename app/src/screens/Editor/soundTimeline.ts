import type {SoundCue, SoundOwner} from '../../../../studio/src/types.ts';
import type {RenderProps, SoundSettings, Storyboard} from '../../../shared/types.ts';
import {updateScene} from './editorState.ts';
import type {Clip} from './timeline.ts';

export type SoundTarget = {kind: 'sfx'; owner: SoundOwner};
const round = (t: number) => Math.round(t * 1000) / 1000;

export function soundSettings(sb: Storyboard, owner: SoundOwner): SoundSettings | undefined {
  const sc = sb.scenes.find((s) => s.id === owner.scene);
  const i = owner.index ?? -1;
  switch (owner.kind) {
    case 'motion':
      return (owner.scene ? sc : sb)?.motion?.[i];
    case 'sound':
      return sc?.sounds?.[i];
    case 'cut':
      return sc?.cutSound;
    case 'media':
      return sc?.media?.[i];
    case 'scene':
      return sc;
    case 'cta':
      return sb.cta ?? undefined;
  }
}

export function patchSound(sb: Storyboard, owner: SoundOwner, patch: SoundSettings) {
  const replace = <T extends SoundSettings>(items?: T[]) =>
    items?.map((item, i) => (i === owner.index ? {...item, ...patch} : item));
  if (owner.kind === 'cta') return sb.cta ? {...sb, cta: {...sb.cta, ...patch}} : sb;
  if (owner.kind === 'motion' && !owner.scene) return {...sb, motion: replace(sb.motion)};
  const sc = sb.scenes.find((s) => s.id === owner.scene);
  if (!sc) return sb;
  switch (owner.kind) {
    case 'motion':
      return updateScene(sb, sc.id, {motion: replace(sc.motion)});
    case 'sound':
      return updateScene(sb, sc.id, {sounds: replace(sc.sounds)});
    case 'cut':
      return updateScene(sb, sc.id, {cutSound: {...sc.cutSound, ...patch}});
    case 'media':
      return updateScene(sb, sc.id, {media: replace(sc.media)});
    case 'scene':
      return updateScene(sb, sc.id, patch);
  }
}

export function moveHit(sb: Storyboard, cue: SoundCue, hit: number, fixed?: boolean) {
  const mix = soundSettings(sb, cue.owner)?.sfxMix;
  const timing = (fixed ?? mix?.hit !== undefined) ? {hit: round(hit)} : {offset: round(hit - cue.base)};
  return patchSound(sb, cue.owner, {sfxMix: {volume: mix?.volume, ...timing}});
}

export function soundClips(props: RenderProps): Clip[] {
  return (props.sfxCues ?? []).flatMap((cue, i) => {
    const audio = props.sfx?.[i];
    if (!audio) return [];
    const duration = Math.min(props.totalSeconds - cue.hit, audio.until === undefined ? 0.16 : audio.until - cue.hit);
    return [
      {
        id: JSON.stringify(cue.owner),
        target: {kind: 'sfx' as const, owner: cue.owner},
        cue,
        label: audio.src.replace(/^sfx\//, ''),
        start: cue.hit,
        duration: Math.max(0.001, duration),
        move: {min: 0, max: Math.max(0, props.totalSeconds - 1 / props.fps)},
      },
    ];
  });
}
