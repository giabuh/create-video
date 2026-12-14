import {SoundPanel} from './SoundPanel.tsx';
import {memo, useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {Expand, Film, MapPin, MessageSquarePlus, Pause, Pencil, Play, SlidersHorizontal, Volume2, VolumeX} from 'lucide-react';
import {canPreview, usePreviewRuntime} from './usePreviewRuntime.ts';
import {Button, fmtTime, IconButton, Popover, Skeleton} from '../../ui/index.ts';
import {useEditor} from './EditorContext.tsx';
import {FrameCapture} from '../../shell/ChatMedia.tsx';
import {useScript} from '../../api/script.ts';
import {useFeedback} from './Feedback.tsx';
import {locate, type Point} from './annotations.ts';
import {FrameAnnotation, type Snapshot} from './FrameAnnotation.tsx';
import {SceneMediaButton} from './SceneMediaButton.tsx';
import {Timeline, type TimelineHandle} from './Timeline.tsx';
import {ShotPanel, LayerPanel, MusicPanel, SceneProperties} from './TimelineProperties.tsx';
import type {Selection} from './timeline.ts';
import {sceneStart} from './editorState.ts';
import {momentTag, sceneAtFrame} from './moment.ts';
import {ScenePanel} from './ScenePanel.tsx';
import {SceneStrip, type SceneStripHandle} from './SceneStrip.tsx';
import {SceneTemplateLine} from './SceneTemplateLine.tsx';
import {StyleControl} from './StyleControl.tsx';
import s from './PreviewPane.module.css';

const playbackEvents = ['play', 'pause', 'ended', 'fullscreenchange', 'mutechange', 'volumechange'] as const;
const SCRUB_SETTLE_MS = 160;

const mediaError = ({error}: {error: Error}): React.ReactNode => {
  const src = /(?:library|music|brands|projects)\/[^\s"')]+/.exec(error.message)?.[0];
  return <div className={s.fallback} role="alert"><Film size={22} aria-hidden /><span>{src ? `Không tải được media: ${src}` : `Không dựng được bản xem trước: ${error.message}`}</span></div>;
};

export default memo(function PreviewPane({lastPosition, jump}: {lastPosition: React.RefObject<number>; jump?: {id: string}}): React.JSX.Element {
  const {slug, storyboard, update, seekToScene, renderProps: incoming, errors, previewOk, previewing, playerRef, save} = useEditor();
  const script = useScript(slug);
  const scripted = !script.data || !!script.data.script || !!script.data.broken;
  const {open,notes} = useFeedback();
  const [advanced, setAdvanced] = useState(false);
  const [editing, setEditing] = useState(false);
  const [selected, setSelected] = useState<Selection | null>(null);
  const [snapshot, setSnapshot] = useState<Snapshot>();
  const timelineRef = useRef<TimelineHandle>(null);
  // while the reject form is open under the scene row the player keeps its height: the column scrolls instead
  const canvasRef = useRef<HTMLDivElement>(null);
  const [holdHeight, setHoldHeight] = useState<number | null>(null);
  const onRejectForm = useCallback((open: boolean) => {
    if (open) playerRef.current?.pause(); // the row follows the playhead: hold it on the scene being decided
    setHoldHeight(open ? canvasRef.current?.offsetHeight ?? null : null);
  }, [playerRef]);
  useEffect(() => {
    const mq = matchMedia('(max-width: 850px)');
    const reset = () => {
      if (mq.matches) { setAdvanced(false); setEditing(false); setSelected(null); }
    };
    mq.addEventListener('change', reset);
    return () => mq.removeEventListener('change', reset);
  }, []);
  const build = usePreviewRuntime(slug);
  // AI can write the storyboard before its new components finish building (or vice versa).
  // Never hand the Player a scene that its registry cannot render.
  const candidate = useMemo(() => build.data && incoming && canPreview(build.data.runtime, incoming)
    ? {...build.data, props: incoming} : null, [build.data, incoming]);
  const previous = useRef<typeof candidate>(null);
  useEffect(() => { if (candidate) previous.current = candidate; }, [candidate]);
  const active = candidate ?? previous.current;
  const renderProps = active?.props ?? incoming;
  const waiting = !!incoming && !candidate;
  const [playback, setPlayback] = useState({playing: false, muted: false, fullscreen: false, volume: 1});
  const [sceneId, setSceneId] = useState<string | null>(null); // scene at the playhead; set state only on a change
  // after a panel edit: keep this scene selected and seek to it once the next preview (new timings) arrives
  const pendingSel = useRef<{id: string; base: typeof renderProps} | null>(null);
  const stripRef = useRef<SceneStripHandle>(null);
  const seekRef = useRef<HTMLInputElement>(null);
  const timeRef = useRef<HTMLSpanElement>(null);
  const drag = useRef<{pointerId: number; frame: number; resume: boolean; timer?: ReturnType<typeof setTimeout>} | null>(null);
  const ready = !!active && previewOk;
  // A chat link may arrive before the player or the target scene's timings.
  const followed = useRef<typeof jump>(undefined);
  useEffect(() => {
    if (!ready || !jump || followed.current === jump || !playerRef.current) return;
    const scene = renderProps?.scenes.find(sc => sc.id === jump.id);
    if (!scene || !renderProps) return;
    followed.current = jump;
    playerRef.current.pause();
    playerRef.current.seekTo(Math.round(scene.start * renderProps.fps));
  }, [jump, ready, renderProps, playerRef]);
  const fps = renderProps?.fps ?? 30;
  const lastFrame = renderProps ? Math.max(0, Math.ceil(renderProps.totalSeconds * fps) - 1) : 0;

  // Sync both controls from the same frame without rendering React on every tick.
  const paintFrame = useCallback((frame: number) => {
    lastPosition.current = frame;
    const id = sceneAtFrame(renderProps, frame);
    stripRef.current?.showFrame(frame, id);
    timelineRef.current?.showFrame(frame);
    if (!pendingSel.current) setSceneId(id);
    const seek = seekRef.current;
    if (seek) {
      const stamp = fmtTime(frame / fps);
      if (seek.valueAsNumber !== frame) seek.value = String(frame);
      seek.style.setProperty('--played', `${frame / Math.max(1, lastFrame) * 100}%`);
      if (timeRef.current?.textContent !== stamp) {
        if (timeRef.current) timeRef.current.textContent = stamp;
        seek.setAttribute('aria-valuetext', stamp);
      }
    }
  }, [fps, lastFrame, renderProps, lastPosition]);

  useEffect(() => {
    const player = ready ? playerRef.current : null;
    if (!player) { stripRef.current?.showFrame(null, null); return; }
    const sync = () => setPlayback({
      playing: player.isPlaying(), muted: player.isMuted(),
      fullscreen: player.isFullscreen(), volume: player.getVolume(),
    });
    const syncFrame = () => {
      if (!drag.current) paintFrame(Math.min(lastFrame, player.getCurrentFrame()));
    };
    const finish = (event: PointerEvent) => {
      const pending = drag.current;
      if (!pending || pending.pointerId !== event.pointerId) return;
      clearTimeout(pending.timer);
      drag.current = null;
      const frame = Math.min(lastFrame, pending.frame);
      if (player.getCurrentFrame() !== frame) player.seekTo(frame);
      paintFrame(frame);
      if (pending.resume && frame < lastFrame) player.play();
    };
    sync();
    syncFrame();
    for (const event of playbackEvents) player.addEventListener(event, sync);
    player.addEventListener('frameupdate', syncFrame);
    player.addEventListener('seeked', syncFrame);
    window.addEventListener('pointerup', finish);
    window.addEventListener('pointercancel', finish);
    return () => {
      clearTimeout(drag.current?.timer);
      drag.current = null;
      for (const event of playbackEvents) player.removeEventListener(event, sync);
      player.removeEventListener('frameupdate', syncFrame);
      player.removeEventListener('seeked', syncFrame);
      window.removeEventListener('pointerup', finish);
      window.removeEventListener('pointercancel', finish);
    };
  }, [ready, playerRef, paintFrame, lastFrame, active?.file]);

  useEffect(() => {
    if (ready && playerRef.current) paintFrame(playerRef.current.getCurrentFrame());
  }, [advanced, paintFrame, ready, playerRef]);

  const select = (id: string | null) => {
    setSceneId(id);
    pendingSel.current = id ? {id, base: renderProps} : null;
  };
  useEffect(() => {
    const p = pendingSel.current;
    if (!p || renderProps === p.base || sceneStart(renderProps, p.id) === null) return;
    pendingSel.current = null;
    seekToScene(p.id);
  }, [renderProps, seekToScene]);
  // before the first frame event (load) or after the selected scene is gone, show the scene at the start
  const shownId = storyboard.scenes.some((x) => x.id === sceneId) ? sceneId : renderProps ? sceneAtFrame(renderProps, 0) : null;

  const moveScrub = (frame: number) => {
    const player = playerRef.current;
    if (!player) return;
    const pending = drag.current;
    if (!pending) { player.seekTo(frame); return; }
    pending.frame = frame;
    paintFrame(frame);
    // Update the picture once the pointer settles. Decoding every position makes the drag stall.
    clearTimeout(pending.timer);
    pending.timer = setTimeout(() => {
      if (player.getCurrentFrame() !== pending.frame) player.seekTo(pending.frame);
    }, SCRUB_SETTLE_MS);
  };

  const frameVars = renderProps ? {'--ar': `${renderProps.width} / ${renderProps.height}`} as React.CSSProperties : undefined;
  const total = lastFrame + 1;
  // Playback time updates the transport, independently of the composition.
  const player = useMemo(() => {
    if (!active) return null;
    const {Player, Reel} = active.runtime;
    return (
      <Player key={active.file} initialFrame={Math.min(lastPosition.current, total - 1)} ref={playerRef} component={Reel} inputProps={active.props} durationInFrames={total} fps={fps}
        compositionWidth={active.props.width} compositionHeight={active.props.height} controls={playback.fullscreen} loop={false}
        autoPlay={playback.playing} initiallyMuted={playback.muted} initialVolume={playback.volume}
        spaceKeyToPlayOrPause={false}
        defaultPremountInSeconds={1} // load the next clip before its cut
        acknowledgeRemotionLicense errorFallback={mediaError} style={{width: '100%'}} />
    );
  }, [active, playerRef, total, fps, playback, lastPosition]);

  const sceneIndex = storyboard.scenes.findIndex(sc => sc.id === shownId);
  const scene = storyboard.scenes[sceneIndex];
  const focus = selected && ('scene' in selected && selected.scene !== shownId) ? null : selected;
  const captureDisabled = !ready || previewing || waiting || save.dirty;
  const moment = (): Snapshot | null => {
    const p = playerRef.current;
    if (!p || !renderProps) return null;
    p.pause();
    const frame = p.getCurrentFrame();
    const id = sceneAtFrame(renderProps, frame);
    return id ? {frame, scene: id, props: renderProps} : null;
  };
  const annotate = (pin?: Point) => {
    const current = moment();
    if (current && !captureDisabled) setSnapshot({...current, pin});
  };
  const feedback = () => {
    const current = moment();
    if (!current) return;
    const {frame, scene: id} = current;
    const line = storyboard.scenes.find(sc => sc.id === id)?.say;
    open({label: `Cảnh ${id} · ${fmtTime(frame / fps)}`, scene: id, at: frame / fps,
      context: momentTag(id, frame, fps) + (line ?? '')});
  };

  let body: React.ReactNode;
  if (!previewOk) {
    body = (
      <div className={s.errors} role="alert">
        <b>Storyboard chưa hợp lệ</b>
        <ul>{errors.map((e, i) => <li key={i}>{e}</li>)}</ul>
      </div>
    );
  } else if (!active && build.isError) {
    body = <div className={s.fallback} role="alert"><Film size={22} aria-hidden /><span>Chưa tải được video. Đang thử lại…</span></div>;
  } else if (!active) {
    body = <div className={s.frame}><Skeleton height="100%" radius={0} /><span className={s.wait}>Đang dựng bản xem trước…</span></div>;
  } else {
    body = (
      <div className={s.frame} data-testid="preview-frame">
        <div data-video-content>{player}</div>
        <button type="button" aria-label="Ghim góp ý trên khung hình" className={s.pin} disabled={captureDisabled}
          onClick={e => annotate(e.detail ? locate(e.currentTarget.getBoundingClientRect(), e.clientX, e.clientY) : undefined)} />
        {(previewing || waiting) && <span className={s.hint} role="status">Đang cập nhật…</span>}
      </div>
    );
  }

  // once on screen: in the scene panel while it is open, else under the scene row (the panel cannot be opened on a phone)
  const templateLine = scene && <SceneTemplateLine key={scene.id} scene={scene} index={sceneIndex} onForm={onRejectForm} />;
  const inPanel = editing && !!scene && !(focus && ['music', 'sfx', 'shot', 'layer'].includes(focus.kind));
  const panel = !editing ? null : focus?.kind === 'music' ? <MusicPanel />
    : focus?.kind === 'sfx' ? <SoundPanel target={focus} />
    : focus?.kind === 'shot' ? <ShotPanel target={focus} />
    : focus?.kind === 'layer' ? <LayerPanel target={focus} />
    : scene ? <ScenePanel key={scene.id} storyboard={storyboard} id={scene.id} update={update} onSelect={select} scripted={scripted}>
      {templateLine}
      {advanced && <SceneProperties scene={scene} focus={focus?.kind ?? 'media'} />}
    </ScenePanel> : null;
  return (
    <section data-side={!!panel || undefined} data-playing={playback.playing || undefined}
      data-portrait={renderProps && renderProps.width < renderProps.height || undefined} className={s.col} aria-label="Xem trước">
      <div className={s.heading}>
        <h2>Dựng video</h2>
        <span>Bấm lên hình để ghim góp ý.</span>
        <StyleControl className={s.style} />
        {renderProps && <Button size="sm" className={s.advanced} icon={<SlidersHorizontal size={16} />} aria-expanded={advanced}
          onClick={() => { setAdvanced(!advanced); setSelected(null); setEditing(false); }}>
          {advanced ? 'Thu gọn' : 'Timeline nâng cao'}
        </Button>}
      </div>
      <div ref={canvasRef} className={s.canvas} style={holdHeight ? {...frameVars, minHeight: holdHeight} : frameVars}>{body}</div>
      {renderProps && <div className={s.timeline}>
        <div className={s.controls}>
          {ready && <div className={s.transport} aria-label="Điều khiển xem trước" role="group">
            <IconButton size="sm" className={s.control} label={playback.playing ? 'Tạm dừng' : 'Phát xem trước'}
              icon={playback.playing ? <Pause size={18} aria-hidden /> : <Play size={18} aria-hidden />}
              onClick={() => playerRef.current?.toggle()} />
            <Popover align="center" side="top" trigger={<IconButton size="sm" className={s.control} label="Âm lượng xem trước"
              icon={playback.muted ? <VolumeX size={18} aria-hidden /> : <Volume2 size={18} aria-hidden />} />}>
              <div className={s.volume}>
                <Button size="sm" onClick={() => playback.muted ? playerRef.current?.unmute() : playerRef.current?.mute()}>{playback.muted ? 'Bật tiếng' : 'Tắt tiếng'}</Button>
                <input type="range" min={0} max={1} step={0.05} value={playback.volume} aria-label="Mức âm lượng"
                  onChange={(event) => playerRef.current?.setVolume(Number(event.target.value))} />
              </div>
            </Popover>
            <span className={s.time}><span ref={timeRef} /> / {fmtTime(total / fps)}</span>
            <input ref={seekRef} className={s.seek} type="range" min={0} max={lastFrame} defaultValue={0}
              aria-label="Tua xem trước" aria-valuetext="0:00" onPointerDown={(event) => {
                const p = playerRef.current;
                if (!p || event.button !== 0 || drag.current) return;
                drag.current = {pointerId: event.pointerId, frame: p.getCurrentFrame(), resume: p.isPlaying()};
                if (drag.current.resume) p.pause();
              }} onChange={(event) => moveScrub(event.currentTarget.valueAsNumber)} />
            <IconButton size="sm" className={s.control} label="Xem toàn màn hình" icon={<Expand size={18} aria-hidden />}
              onClick={() => playerRef.current?.requestFullscreen()} />
            <FrameCapture slug={slug} disabled={captureDisabled} current={() => {
              const current = moment();
              return current && {...current, tag: momentTag(current.scene, current.frame, fps)};
            }} />
            <IconButton size="sm" label="Chú thích khung hình và khoảng thời gian" icon={<MapPin size={17} />}
              disabled={captureDisabled} onClick={() => annotate()} />
          </div>}
        </div>
        {shownId && <div className={s.context}>
          <div className={s.scene}>
            <b>{scene ? `Cảnh ${sceneIndex + 1}` : 'CTA'}</b>
            {notes.some(n=>n.scene===shownId&&!n.sent)&&<small>Đã gom góp ý</small>}
            {scene && <span title={scene.say || scene.caption}>{scene.say || scene.caption || scene.id}</span>}
          </div>
          {scene && <SceneMediaButton id={scene.id} />}
          {(scene || panel) && <Button className={s.edit} size="sm" icon={<Pencil size={15} />} aria-expanded={editing}
            onClick={() => { playerRef.current?.pause(); setEditing(!editing); setSelected(null); }}>
            {editing ? 'Ẩn chỉnh sửa' : 'Tự sửa'}
          </Button>}
          <Button size="sm" variant="primary" icon={<MessageSquarePlus size={16} aria-hidden />} disabled={!ready || waiting}
            onClick={feedback}>Góp ý cảnh này</Button>
        </div>}
        {!inPanel && templateLine}
        {advanced ? <Timeline ref={timelineRef} props={renderProps} selected={focus}
          select={target => { setSelected(target); setEditing(true); }} /> : <SceneStrip ref={stripRef} />}
      </div>}
      {panel}
      {snapshot && <FrameAnnotation slug={slug} snapshot={snapshot} close={() => setSnapshot(undefined)} />}
    </section>
  );
});
