import {soundClips} from './soundTimeline.ts';
import {useImperativeHandle, useLayoutEffect, useMemo, useRef, useState} from 'react';
import type {RenderProps} from '../../../shared/types.ts';
import {useConfig} from '../../api/hooks.ts';
import {Button, fmtClock, fmtSec, toast} from '../../ui/index.ts';
import {useEditor} from './EditorContext.tsx';
import {useFeedback} from './Feedback.tsx';
import {sceneLabel} from './editorState.ts';
import {dragSpan, feedbackRange, footageClips, lanes, layerClip, retime, sceneClip, sceneVoice, type Clip, type Selection, type Span} from './timeline.ts';
import s from './Timeline.module.css';

type Action = 'resize' | 'move';
export type TimelineHandle = {showFrame(frame: number): void};

export function Timeline({ref, props, selected, select}: {
  ref: React.Ref<TimelineHandle>; props: RenderProps; selected: Selection | null; select(target: Selection): void;
}) {
  const {storyboard, playerRef, update, previewing, save, runPreview} = useEditor();
  const config = useConfig().data?.data;
  const {notes} = useFeedback();
  const {totalSeconds: total, fps} = props;
  const grid = useRef<HTMLDivElement>(null);
  const head = useRef<HTMLDivElement>(null);
  const view = useRef({width: 0, viewport: 0, scroll: 0});
  const [drag, setDrag] = useState<{clip: Clip; action: Action; x: number; delta: number; base: typeof storyboard} | null>(null);
  const moved = useRef(false);
  const [note, setNote] = useState<string>();
  const editable = !previewing && !save.dirty;

  function paint(frame: number) {
    const {width, viewport, scroll} = view.current;
    const x = (frame / fps / total) * width;
    if (head.current) head.current.style.transform = `translateX(${x}px)`;
    if (grid.current && width > viewport && (x < scroll || x > scroll + viewport)) {
      grid.current.scrollLeft = Math.max(0, x - viewport / 2);
    }
  }
  useImperativeHandle(ref, () => ({showFrame: paint}));
  useLayoutEffect(() => {
    const root = grid.current, body = head.current?.parentElement;
    if (!root || !body) return;
    const measure = () => {
      view.current = {width: body.clientWidth, viewport: root.clientWidth - body.offsetLeft, scroll: root.scrollLeft};
      paint(playerRef.current?.getCurrentFrame() ?? 0);
    };
    const observer = new ResizeObserver(measure);
    observer.observe(body);
    observer.observe(root);
    measure();
    return () => observer.disconnect();
  }, [total, fps, playerRef]);

  const clips = useMemo(() => {
    const shots: Clip[] = [], cuts: Clip[] = [], media: Clip[] = [], captions: Clip[] = [], voices: Clip[] = [], layers: Clip[] = [];
    const specs = new Map(storyboard.scenes.map(sc => [sc.id, sc]));
    for (const timing of props.scenes) {
      const {id, start, duration, voice} = timing;
      const sc = specs.get(id);
      if (!sc) continue;
      shots.push(...footageClips(timing));
      if (timing !== props.scenes[0]) cuts.push({id:'cut-'+id, target:{kind:'media',scene:id},start,
        duration: Math.min(duration, timing.transition === 'cut' ? 1/fps : props.transitionSeconds ?? .3),label:timing.transition});
      const pause = sceneVoice(storyboard, sc, config).pause;
      media.push({...sceneClip(sc, timing, pause), label: sceneLabel(sc)});
      if (sc.caption || sc.overlay?.text) captions.push({
        id: 'text-' + id, target: {kind: 'text', scene: id}, start,
        duration: timing.captions?.at(-1)?.end ?? duration, label: sc.caption || sc.overlay!.text,
      });
      if (sc.say) voices.push({
        id: 'voice-' + id, target: {kind: 'voice', scene: id}, start,
        duration: voice?.duration ?? Math.max(.05, duration - pause), label: (voice ? '' : 'Chờ tạo · ') + sc.say,
      });
      timing.motion?.forEach((item, index) => {
        const layer = sc.motion?.[index];
        if (layer?.component === item.component && !layer.component.endsWith('/Beat')) layers.push(layerClip({kind: 'layer', scene: id, index}, layer, item, timing));
      });
    }
    props.overlays?.forEach((item, index) => {
      const layer = storyboard.motion?.[index];
      if (layer?.component === item.component && !layer.component.endsWith('/Beat')) layers.push(layerClip({kind: 'layer', index}, layer, item, {start: 0, duration: total}));
    });
    return {sounds:lanes(soundClips(props)),media, shots, cuts, captions, voices, layers: lanes(layers)};
  }, [props, total, storyboard, config, fps]);
  const markers = notes.flatMap((n, index) => {
    const range = feedbackRange(n, props);
    return range ? [{...range, index, text: n.text}] : [];
  });
  const style = ({start, duration}: Span) => ({left: `${100 * start / total}%`, width: `${100 * duration / total}%`});
  const seek = (second: number) => {
    playerRef.current?.pause();
    playerRef.current?.seekTo(Math.min(Math.ceil(total * fps) - 1, Math.round(second * fps)));
  };
  const commit = (clip: Clip, action: Action, delta: number, base = storyboard) => {
    if (!editable || base !== storyboard) {
      toast({title: 'Bản dựng vừa thay đổi. Hãy chờ cập nhật rồi kéo lại.'});
      return;
    }
    update(sb => retime(sb, clip, action, delta));
  };
  function button(clip: Clip, track: string) {
    const active = JSON.stringify(selected) === JSON.stringify(clip.target);
    const ghost = drag?.clip.id === clip.id ? dragSpan(clip, drag.action, drag.delta) : undefined;
    const hint = clip.cue ? 'Kéo để dời âm nhấn' : clip.move ? 'Kéo để dời, kéo cạnh phải để đổi thời lượng' : clip.resize ? (clip.target.kind === 'shot' ? 'Kéo để dời điểm cắt' : 'Kéo để đổi thời lượng cảnh') : '';
    const title = `${track} · ${clip.label} · ${fmtClock(clip.start)} · ${fmtSec(clip.duration)}`;
    return <button key={clip.id} type="button" className={s.clip} data-sound={clip.cue ? true : undefined} aria-label={title} title={title + (hint ? '\n' + hint : '')}
      aria-pressed={active} style={style(ghost ?? clip)} data-drag={ghost && true} data-action={editable && (clip.move ? 'move' : clip.resize ? 'resize' : undefined)}
      onClick={e => {
        if (moved.current && e.detail) { moved.current = false; return; }
        setNote(undefined);
        if (clip.target.kind !== 'music') seek(clip.start);
        select(clip.target);
      }}
      onKeyDown={e => {
        if (!editable || (!clip.resize && !clip.move) || !['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
        e.preventDefault();
        commit(clip, clip.move && (!clip.resize || !e.shiftKey) ? 'move' : 'resize', (e.key === 'ArrowRight' ? 1 : -1) / fps);
      }}
      onPointerDown={e => {
        moved.current = false;
        if (!editable || (!clip.resize && !clip.move) || !e.isPrimary || e.button !== 0) return;
        playerRef.current?.pause();
        e.currentTarget.setPointerCapture(e.pointerId);
        const move = clip.move && (!clip.resize || e.currentTarget.getBoundingClientRect().right - e.clientX > 9);
        setDrag({clip, action: move ? 'move' : 'resize', x: e.clientX, delta: 0, base: storyboard});
      }}
      onPointerMove={e => {
        if (!drag || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
        const dx = e.clientX - drag.x;
        if (!moved.current && Math.abs(dx) < 3) return;
        moved.current = true;
        setDrag({...drag, delta: Math.round(dx / view.current.width * total * fps) / fps});
      }}
      onPointerUp={e => {
        if (!drag || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
        setDrag(null);
        if (moved.current) commit(drag.clip, drag.action, drag.delta, drag.base);
      }}
      onPointerCancel={() => setDrag(null)}>
      {ghost && moved.current ? fmtSec(drag?.action === 'move' ? ghost.start : ghost.duration) : clip.label}
      {clip.resize && editable && <i aria-hidden />}
    </button>;
  }
  function row(title: string, children: React.ReactNode, violet = false) {
    return <div className={s.row} key={title} role="group" aria-label={title}>
      <span className={s.label}>{title}</span>
      <div className={s.lane} data-violet={violet || undefined}>{children}</div>
    </div>;
  }
  const music = storyboard.music;
  return <div className={s.wrap}>
    <div className={s.grid} ref={grid} aria-label="Dòng thời gian" role="group"
      onScroll={e => { view.current.scroll = e.currentTarget.scrollLeft; }}>
      <div className={s.tracks} style={{minWidth: `calc(var(--label) + ${Math.max(350, clips.media.length * 54)}px)`}}>
        {row('Hình ảnh', <>{clips.media.map(c => button(c, 'Hình ảnh'))}
          {props.cta && <button type="button" className={s.clip} style={style({start: total - props.cta.duration, duration: props.cta.duration})}
            onClick={() => seek(total - props.cta!.duration)}>CTA</button>}</>)}
        {clips.shots.length > 0 && row('Tư liệu', clips.shots.map(c=>button(c,'Tư liệu')))}
        {clips.cuts.length > 0 && row('Chuyển cảnh', clips.cuts.map(c=>button(c,'Chuyển cảnh')), true)}
        {row('Văn bản', clips.captions.length ? clips.captions.map(c => button(c, 'Văn bản')) : <span className={s.empty}>Chưa có phụ đề</span>, true)}
        {clips.layers.map((items, i) => row('Lớp ' + (i + 1), items.map(c => button(c, 'Lớp')), true))}
        {row('Giọng', clips.voices.length ? clips.voices.map(c => button(c, 'Giọng')) : <span className={s.empty}>Không có lời đọc</span>)}
        {!props.sfxCues && !!props.sfx?.length && row('SFX',
          <Button size="sm" disabled={!editable} onClick={runPreview}>Cập nhật xem trước để chỉnh {props.sfx.length} âm thanh</Button>)}
        {clips.sounds.map((items,i)=>row('SFX '+(i+1),items.map(c=>button(c,'SFX'))))}
        {row('Nhạc', <>{button({id: 'music', target: {kind: 'music'}, start: 0, duration: total, label: music?.file ?? '+ Chọn nhạc nền'}, 'Nhạc')}
          {props.music?.beats?.map((t,i)=><span key={i} className={s.beat} data-weak={!props.music?.beatUsable || undefined}
            style={{left:(100*t/total)+'%'}} aria-hidden/>)}</>, true)}
        {row('Góp ý', markers.length ? markers.map(marker =>
          <button type="button" key={marker.index} className={s.marker} style={style(marker)} title={marker.text}
            aria-label={`Góp ý tại ${fmtClock(marker.start)} · ${marker.text}`}
            onClick={() => { seek(marker.start); setNote(marker.text); }}>{marker.index + 1}</button>
        ) : <span className={s.empty}>Chưa có góp ý</span>)}
        <div className={s.scale}><div className={s.head} ref={head} /></div>
      </div>
    </div>
    <div className={s.hint}>{note ?? 'Chọn đoạn để sửa. Kéo cạnh phải để chỉnh thời lượng. Với cảnh có lời đọc, chỉ khoảng nghỉ thay đổi.'}</div>
  </div>;
}
