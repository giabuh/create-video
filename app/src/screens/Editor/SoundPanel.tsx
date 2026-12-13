import {useState} from 'react';
import type {SceneSpec} from '../../../shared/types.ts';
import {useSfx} from '../../api/hooks.ts';
import {Button, Field, Input, NumberField, Select} from '../../ui/index.ts';
import {useEditor} from './EditorContext.tsx';
import {updateScene} from './editorState.ts';
import {moveHit, patchSound, soundSettings, type SoundTarget} from './soundTimeline.ts';
import s from './ScenePanel.module.css';

export function AddSound({scene}: {scene: SceneSpec}) {
  const {storyboard, update, renderProps, playerRef} = useEditor();
  const files = useSfx();
  const [file, setFile] = useState('');
  const [word, setWord] = useState('');
  if (!files.data?.length || !renderProps || storyboard.sfx === null) return null;
  const timing = renderProps.scenes.find((sc) => sc.id === scene.id);
  if (!timing) return null;
  const normalized = (text: string) =>
    text
      .toLowerCase()
      .normalize('NFC')
      .replace(/[^\p{L}\p{N}]+/gu, ' ')
      .trim();
  const phrase = normalized(word);
  const invalid =
    !!scene.say &&
    !!word.trim() &&
    (!phrase ||
      ![scene.say, scene.caption ?? ''].some((s) => (' ' + normalized(s) + ' ').includes(' ' + phrase + ' ')));
  const add = () => {
    const now = (playerRef.current?.getCurrentFrame() ?? 0) / renderProps.fps;
    const start = Math.max(0, Math.min(timing.duration - 1 / renderProps.fps, now - timing.start));
    const cue = scene.say && word.trim() ? {at: word.trim()} : {start};
    update((sb) => updateScene(sb, scene.id, {sounds: [...(scene.sounds ?? []), {sfx: file, ...cue}]}));
    setWord('');
  };
  return (
    <details>
      <summary>Thêm hiệu ứng âm thanh</summary>
      <Field label="Âm thanh">
        <Select
          value={file || null}
          placeholder="Chọn tệp"
          options={files.data.map((f) => ({label: f.name, value: f.name}))}
          onChange={setFile}
        />
      </Field>
      {scene.say && (
        <Field label="Mốc từ đọc">
          <Input placeholder="Để trống để dùng vị trí phát" value={word} onChange={(e) => setWord(e.target.value)} />
        </Field>
      )}
      {invalid && <small role="alert">Chọn một từ hoặc cụm từ có trong lời đọc hay phụ đề của cảnh.</small>}
      {scene.sounds?.map((cue, i) => (
        <div key={i}>
          <small>
            {cue.sfx} ·{' '}
            {cue.at ? (typeof cue.at === 'string' ? cue.at : cue.at.word) : (cue.start ?? 0).toFixed(2) + ' s'}
          </small>
          <Button
            size="sm"
            onClick={() =>
              update((b) => updateScene(b, scene.id, {sounds: scene.sounds?.filter((_, index) => index !== i)}))
            }
          >
            Xóa
          </Button>
        </div>
      ))}
      <Button size="sm" disabled={!file || invalid} onClick={add}>
        Thêm vào cảnh
      </Button>
    </details>
  );
}

export function SoundPanel({target}: {target: SoundTarget}) {
  const {storyboard: sb, update, renderProps: props} = useEditor();
  const files = useSfx();
  const o = target.owner;
  const n =
    props?.sfxCues?.findIndex(
      (c) => c.owner.kind === o.kind && c.owner.index === o.index && c.owner.scene === o.scene,
    ) ?? -1;
  const cue = props?.sfxCues?.[n],
    audio = props?.sfx?.[n];
  if (!props || !cue || !audio) return null;
  const spec = soundSettings(sb, o);
  const fixed = spec?.sfxMix?.hit !== undefined;
  const file = audio.src.replace(/^sfx\//, '');
  const scene = sb.scenes.find((sc) => sc.id === o.scene);
  const layer = (o.scene ? scene : sb)?.motion?.[o.index ?? -1];
  const at =
    o.kind === 'sound'
      ? scene?.sounds?.[o.index ?? -1]?.at
      : o.kind === 'motion'
        ? (layer?.at ?? (typeof layer?.start === 'object' ? layer.start.at : undefined))
        : undefined;
  const anchor = at ? 'Từ đọc “' + (typeof at === 'string' ? at : at.word) + '”' : 'Mốc gốc';
  const max = props.totalSeconds - 1 / props.fps;
  return (
    <section className={s.panel} aria-label="Thuộc tính âm thanh">
      <h3>Hiệu ứng âm thanh</h3>
      <Field label="Tệp hiệu ứng">
        <Select
          value={file}
          options={[...new Set([file, ...(files.data ?? []).map((f) => f.name)])].map((value) => ({
            label: value,
            value,
          }))}
          onChange={(sfx) => update((b) => patchSound(b, o, {sfx}))}
        />
      </Field>
      <audio src={'/sfx/' + encodeURIComponent(file)} controls preload="none" style={{width: '100%', flexShrink: 0}} />
      <small>
        {fixed ? 'Giây cố định' : anchor + ' · ' + cue.base + ' s'} · Điểm nhấn {cue.hit} s
      </small>
      <Field label={fixed ? 'Thời điểm phát' : 'Độ lệch so với mốc'}>
        <NumberField
          suffix="s"
          decimals={3}
          step={0.01}
          min={fixed ? 0 : -cue.base}
          max={fixed ? max : max - cue.base}
          value={fixed ? cue.hit : cue.hit - cue.base}
          onChange={(v) => {
            if (v !== null) update((b) => moveHit(b, cue, Math.max(0, Math.min(max, fixed ? v : cue.base + v))));
          }}
        />
      </Field>
      <Field label="Âm lượng riêng">
        <NumberField
          min={0}
          max={100}
          value={Math.round(audio.volume * 100)}
          suffix="%"
          onChange={(v) => {
            if (v !== null && v >= 0 && v <= 100)
              update((b) => patchSound(b, o, {sfxMix: {...spec?.sfxMix, volume: v / 100}}));
          }}
        />
      </Field>
      <Button size="sm" onClick={() => update((b) => moveHit(b, cue, cue.hit, !fixed))}>
        {fixed ? 'Gắn lại mốc gốc' : 'Tách khỏi mốc'}
      </Button>
      {o.kind === 'sound' && scene && (
        <Button
          size="sm"
          onClick={() =>
            update((b) => updateScene(b, scene.id, {sounds: scene.sounds?.filter((_, i) => i !== o.index)}))
          }
        >
          Xóa âm thanh
        </Button>
      )}
    </section>
  );
}
