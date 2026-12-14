import {memo, useEffect, useImperativeHandle, useMemo, useRef} from 'react';
import {Megaphone} from 'lucide-react';
import {useSceneTemplates} from '../../api/hooks.ts';
import {fmtClock, fmtSec} from '../../ui/index.ts';
import {useEditor} from './EditorContext.tsx';
import {sceneLabel, sceneRange} from './editorState.ts';
import {sceneTemplateOf, usesVideoStyle} from './sceneTemplateUse.ts';
import {Thumb} from './SceneThumb.tsx';
import s from './SceneStrip.module.css';

export type SceneStripHandle = {showFrame(frame: number | null, id: string | null): void};

type Metrics = {chip: HTMLButtonElement; left: number; travel: number; max: number; scroll: number};

/** Read geometry only on scene changes and resize. Reading scrollLeft every frame forces layout. */
function follow(chip: HTMLButtonElement, progress: number, cache: React.RefObject<Metrics | null>): void {
  const strip = chip.parentElement;
  if (!strip) return;
  if (cache.current?.chip !== chip) {
    const width = strip.clientWidth;
    cache.current = {
      chip, left: chip.offsetLeft - strip.offsetLeft + 4 - width / 2,
      travel: chip.offsetWidth - 8, max: strip.scrollWidth - width, scroll: strip.scrollLeft,
    };
  }
  const m = cache.current;
  const target = Math.max(0, Math.min(m.max, Math.round(m.left + m.travel * progress)));
  if (target !== m.scroll) {
    strip.scrollLeft = target;
    m.scroll = target;
  }
}

export const SceneStrip = memo(function SceneStrip({ref}: {ref: React.Ref<SceneStripHandle>}): React.JSX.Element | null {
  const {storyboard, renderProps, seekToScene} = useEditor();
  // scene templates still waiting for a decision; nothing is marked while the library is unknown
  const library = useSceneTemplates(usesVideoStyle(storyboard)).data;
  const fresh = useMemo(() => new Set(library?.templates.filter((t) => t.status === 'pending').map((t) => t.id)), [library]);
  const stripRef = useRef<HTMLDivElement>(null);
  const buttons = useRef(new Map<string, HTMLButtonElement>());
  const current = useRef<HTMLButtonElement | null>(null);
  const ranges = useMemo(() => {
    const map = new Map<string, [number, number]>();
    for (const sc of renderProps?.scenes ?? []) map.set(sc.id, [sc.start, sc.start + sc.duration]);
    const cta = sceneRange(renderProps, 'cta');
    if (cta) map.set('cta', cta);
    return map;
  }, [renderProps]);
  const position = useRef(0);
  const metrics = useRef<Metrics | null>(null);

  // Playback updates only the selected button. The filmstrip itself renders when the storyboard changes.
  useImperativeHandle(ref, () => ({
    showFrame(frame, id) {
      const chip = id === null ? null : buttons.current.get(id) ?? null;
      if (chip !== current.current) {
        current.current?.removeAttribute('aria-current');
        current.current = chip;
        chip?.setAttribute('aria-current', 'true');
      }
      if (!chip || !renderProps || frame === null || id === null) return;
      const [start, end] = ranges.get(id) ?? [0, 0];
      const progress = end > start ? Math.max(0, Math.min(1, (frame - Math.round(start * renderProps.fps)) / ((end - start) * renderProps.fps))) : 0;
      position.current = progress;
      follow(chip, progress, metrics);
      chip.style.setProperty('--position', String(progress));
    },
  }), [renderProps, ranges]);

  useEffect(() => {
    // The same scene can have new bounds after a storyboard edit.
    metrics.current = null;
    if (current.current) follow(current.current, position.current, metrics);
  }, [renderProps]);

  useEffect(() => {
    const strip = stripRef.current;
    if (!strip) return;
    let width = strip.clientWidth;
    const observer = new ResizeObserver(() => {
      if (strip.clientWidth === width) return;
      width = strip.clientWidth;
      metrics.current = null;
      if (current.current) follow(current.current, position.current, metrics);
    });
    observer.observe(strip);
    return () => observer.disconnect();
  }, [!!renderProps]);

  if (!renderProps) return null;
  const bg = renderProps.brand.colors.background;
  const chip = (id: string, label: string, aria: string, thumb: React.ReactNode, isNew = false) => {
    const range = ranges.get(id);
    const duration = range ? range[1] - range[0] : null;
    return (
      <button key={id} type="button" className={s.chip} data-scene={id} aria-label={aria}
        ref={(el) => { if (el) buttons.current.set(id, el); else buttons.current.delete(id); }}
        style={duration === null ? undefined : {'--duration': duration} as React.CSSProperties}
        onClick={() => seekToScene(id)}>
        <span className={s.start}>{range ? fmtClock(range[0]) : '—'}</span>
        <span className={s.thumbnail}>
          {thumb}
          {isNew && <span className={s.fresh}>Mẫu mới</span>}
          {duration !== null && <span className={s.dur}>{fmtSec(duration)}</span>}
          {duration !== null && duration > 0 && <span className={s.playhead} data-testid="timeline-playhead" aria-hidden />}
        </span>
        <span className={s.info}><b title={label}>{label}</b></span>
      </button>
    );
  };

  return (
    <div ref={stripRef} onScroll={e => {
      if (metrics.current) metrics.current.scroll = e.currentTarget.scrollLeft;
    }} className={s.strip} role="group" aria-label="Các cảnh">
      {storyboard.scenes.map((sc) => {
        const isNew = fresh.has(sceneTemplateOf(sc)?.id ?? '');
        return chip(sc.id, sceneLabel(sc), `Tới cảnh ${sc.id}${isNew ? ', dùng mẫu cảnh mới' : ''}`, <Thumb scene={sc} bg={bg} />, isNew);
      })}
      {renderProps.cta && chip('cta', 'CTA', 'Tới CTA', <Megaphone size={20} aria-hidden />)}
    </div>
  );
});
