import type {MotionSpec, SceneSpec, TransitionName} from '../../../shared/types.ts';
import {useConfig, useMusic} from '../../api/hooks.ts';
import {Field, NumberField, Select} from '../../ui/index.ts';
import {useEditor} from './EditorContext.tsx';
import {updateScene} from './editorState.ts';
import {layerClip, patchLayer, sceneVoice, seconds, type LayerTarget} from './timeline.ts';
import s from './ScenePanel.module.css';

function Numeric({label, value, onChange, min = 0, max, suffix = 's', step = .1}: {
  label: string; value: number; onChange(value: number): void; min?: number; max?: number; suffix?: string; step?: number;
}) {
  return <Field label={label}><NumberField value={value} min={min} max={max} decimals={step === 1 ? 0 : 3} suffix={suffix}
    step={step} onChange={v => {
      if (v !== null && Number.isFinite(v) && v !== value && v >= min && (max === undefined || v <= max)) onChange(seconds(v));
    }} /></Field>;
}

const transitions: Record<TransitionName, string> = {
  cut: 'Cắt thẳng', fade: 'Mờ dần', slide: 'Trượt', push: 'Đẩy', cube: 'Lập phương',
  wipe: 'Quét', flip: 'Lật', clockWipe: 'Quét vòng', mix: 'Luân phiên',
};

export function SceneProperties({scene, focus}: {scene: SceneSpec; focus: 'voice' | 'media' | 'text'}) {
  const {storyboard, renderProps, update} = useEditor();
  const config = useConfig().data?.data;
  const voice = sceneVoice(storyboard, scene, config);
  const resolved = renderProps?.scenes.find(sc => sc.id === scene.id);
  const edit = (patch: Partial<SceneSpec>) => update(sb => updateScene(sb, scene.id, patch));
  if (focus === 'text') return <div className={s.properties}>
    {scene.overlay && <Field label="Chữ phủ trên hình">
      <textarea className={s.overlay} value={scene.overlay.text}
        onChange={e => edit({overlay: {...scene.overlay!, text: e.target.value}})} />
    </Field>}
    <Numeric label="Cỡ phụ đề toàn video" value={Number(storyboard.captions?.size ?? renderProps?.captions?.size ?? 48)}
      min={1} step={1} suffix="px" onChange={size => update(sb => ({...sb, captions: {...sb.captions, size}}))} />
  </div>;
  return <div className={s.properties}>
    {focus === 'media' && <Field label="Chuyển vào cảnh"><Select size="sm" value={scene.transition ?? resolved?.transition ?? 'cut'}
      options={Object.entries(transitions).map(([value, label]) => ({value: value as TransitionName, label}))}
      onChange={transition => edit({transition})} /></Field>}
    {scene.say ? <>
      <Numeric label="Nghỉ sau câu" value={voice.pause} onChange={pauseAfter => edit({pauseAfter})} />
      {focus === 'voice' && <>
        <Numeric label="Tốc độ đọc" min={.5} max={2} step={.05} suffix="×" value={voice.speed}
          onChange={speed => edit({tts: {...scene.tts, speed}})} />
        <small>Thay đổi giọng có thể cần tạo lại âm thanh.</small>
      </>}
    </> : <Numeric label="Thời lượng cảnh" min={.05} value={scene.duration ?? resolved?.duration ?? 1}
      onChange={duration => edit({duration})} />}
  </div>;
}

export function MusicPanel() {
  const {storyboard, update, renderProps} = useEditor();
  const music = useMusic();
  const config = useConfig().data?.data;
  const current = storyboard.music;
  const files = new Set(music.data?.map(m => m.name));
  if (current) files.add(current.file);
  return <section className={s.panel} aria-label="Thuộc tính nhạc">
    <h3>Nhạc nền</h3>
    <Field label="Bản nhạc"><Select value={current?.file ?? '-'} size="sm"
      options={[{value: '-', label: 'Không nhạc'}, ...[...files].map(value => ({value, label: value}))]}
      onChange={file => update(sb => ({...sb, music: file === '-' ? null : {...sb.music, file}}))} /></Field>
    {music.isError && <small role="alert">Chưa tải được danh sách nhạc.</small>}
    {current && <Numeric label="Âm lượng nhạc" min={0} max={100} suffix="%" step={1}
      value={Math.round((current.volume ?? renderProps?.music?.volume ?? config?.music.volume ?? .15) * 100)}
      onChange={level => update(sb => sb.music ? {...sb, music: {...sb.music, volume: level / 100}} : sb)} />}
  </section>;
}

export function LayerPanel({target}: {target: LayerTarget}) {
  const {storyboard, update, renderProps: props} = useEditor();
  const id = target.scene;
  const scope = id === undefined ? storyboard : storyboard.scenes.find(sc => sc.id === id);
  const scene = props?.scenes.find(sc => sc.id === id);
  const layer = scope?.motion?.[target.index];
  const timing = (id === undefined ? props?.overlays : scene?.motion)?.[target.index];
  if (!layer || !timing || timing.component !== layer.component || !props) return null;
  const span = scene ?? {start: 0, duration: props.totalSeconds};
  const clip = layerClip(target, layer, timing, span);
  const edit = (patch: Partial<MotionSpec>) => update(sb => patchLayer(sb, target, patch));
  const start = typeof layer.start === 'number' ? layer.start : timing.start;
  const duration = layer.duration ?? timing.duration;
  return <section className={s.panel} aria-label="Thuộc tính lớp">
    <h3>{layer.component}</h3>
    {clip.move ? <>
      <Numeric label={scene ? 'Bắt đầu trong cảnh' : 'Bắt đầu trong video'} value={start}
        max={seconds(span.duration - duration)} onChange={next => edit({start: next, duration})} />
      <Numeric label="Thời lượng" min={.05} max={seconds(span.duration - start)} value={duration}
        onChange={next => edit({duration: next})} />
    </> : <small>Thời gian xuất hiện theo mốc trong kịch bản.</small>}
    <Numeric label="Độ hiện rõ" min={0} max={100} suffix="%" step={1} value={Math.round((layer.opacity ?? 1) * 100)}
      onChange={opacity => edit({opacity: opacity / 100})} />
    <Numeric label="Tỉ lệ" min={30} max={200} suffix="%" step={1} value={Math.round((layer.scale ?? 1) * 100)}
      onChange={scale => edit({scale: scale / 100})} />
  </section>;
}
