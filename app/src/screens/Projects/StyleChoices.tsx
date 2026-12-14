import {useState} from 'react';
import {RadioGroup} from 'radix-ui';
import {Sparkles, SwatchBook} from 'lucide-react';
import type {ScenePreview, SceneTemplate, VideoStyleInfo} from '../../../shared/sceneTemplates.ts';
import s from './StyleChoices.module.css';

const AUTO = ':auto';

/** Every style, the ones the assistant picks by default for this kind of video first. */
export function orderStyles(styles: VideoStyleInfo[], kind: string | null | undefined): VideoStyleInfo[] {
  const first = (st: VideoStyleInfo) => (st.defaultFor as string[]).includes(kind ?? '');
  return [...styles.filter(first), ...styles.filter((st) => !first(st))];
}

/** A clip that shows the style: any scene template rendered in it. */
export function stylePreview(templates: SceneTemplate[], style: string): ScenePreview | null {
  for (const t of templates) {
    const clip = t.previews.find((p) => p.style === style);
    if (clip) return clip;
  }
  return null;
}

function Clip({clip}: {clip: ScenePreview | null}): React.JSX.Element {
  const [flat, setFlat] = useState(false);
  const [failed, setFailed] = useState(false);
  const still = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.motion === 'off';
  if (!clip || failed) return <span className={s.clip} data-empty aria-hidden><SwatchBook size={20} /></span>;
  // Muted loop, decoration for the radio: with reduced motion it stays on its first frame.
  return (
    <span className={s.clip} data-flat={flat || undefined} aria-hidden>
      <video src={`/samples/${clip.file.split('/').map(encodeURIComponent).join('/')}`} muted loop playsInline autoPlay={!still} preload="metadata" tabIndex={-1}
        onLoadedMetadata={(e) => setFlat(e.currentTarget.videoWidth > e.currentTarget.videoHeight)} onError={() => setFailed(true)} />
    </span>
  );
}

/** The video styles as moving previews; one is chosen. `auto` adds "AI tự chọn" (value null) in front. */
export function StyleChoices({styles, templates, value, onChange, kind, auto, disabled, label}: {
  styles: VideoStyleInfo[]; templates: SceneTemplate[]; value: string | null; onChange(style: VideoStyleInfo | null): void;
  kind?: string | null; auto?: boolean; disabled?: boolean; label: string;
}): React.JSX.Element {
  const list = orderStyles(styles, kind);
  return (
    <RadioGroup.Root className={s.list} aria-label={label} disabled={disabled} value={value ?? (auto ? AUTO : '')}
      onValueChange={(v) => onChange(list.find((st) => st.id === v) ?? null)}>
      {auto && (
        <RadioGroup.Item value={AUTO} className={s.item}>
          <span className={s.clip} data-empty aria-hidden><Sparkles size={20} /></span>
          <span className={s.text}><b>AI tự chọn</b><span>Trợ lý chọn phong cách hợp với nội dung video.</span></span>
          <span className={s.mark} aria-hidden />
        </RadioGroup.Item>
      )}
      {list.map((st) => (
        <RadioGroup.Item key={st.id} value={st.id} className={s.item}>
          <Clip clip={stylePreview(templates, st.id)} />
          <span className={s.text}>
            <b>{st.title}</b>
            {st.description && <span>{st.description}</span>}
            {kind && (st.defaultFor as string[]).includes(kind) && <small>Thường dùng cho loại video này</small>}
          </span>
          <span className={s.mark} aria-hidden />
        </RadioGroup.Item>
      ))}
    </RadioGroup.Root>
  );
}
