// One statement to remember, with footage. band: an accent line is drawn across the frame and opens into a light band; words rise in.
// sheet: a paper page; the footage settles into a rounded window under the text (landscape: paper slides in on the left); lines come into focus.
import React from 'react';
import {AbsoluteFill} from 'remotion';
import {auditRole, enterAt, exitAt, itemTime, itemsAtShape, useKit, useSeconds} from '../../kit';
import {choice, lines, media, numDefault, optText, z, type MotionProps} from '../../motion/schema';
import {useStyle} from '../../styles';
import {defineScene} from '../define';
import {Backdrop, MediaCredit, displayType, emphasisType, splitMark, useFitLines} from '../shared';

const schema = z.object({
  layout: choice('Bố cục', ['band', 'sheet'], 'band', {band: 'Dải chữ ngang hình', sheet: 'Chữ trên nền giấy'}),
  lines: lines('Các dòng chữ (mỗi dòng một cụm nghĩa)'),
  mark: optText('Cụm từ nhấn (có trong một dòng)'),
  src: media('Hình quay'),
  from: numDefault('Bắt đầu từ giây', 0, {min: 0, step: 0.1}),
  focusX: numDefault('Tâm hình ngang', 0.5, {min: 0, max: 1, step: 0.05}),
  focusY: numDefault('Tâm hình dọc', 0.5, {min: 0, max: 1, step: 0.05}),
  ...itemsAtShape,
});
type P = MotionProps<typeof schema>;

const Band: React.FC<P> = ({lines: raw, mark, itemTimes, layerSeconds, area, src, from, focusX, focusY}) => {
  const s = useStyle();
  const K = s.motion;
  const {content, short} = useKit();
  const t = useSeconds();
  const {size, shown, oneRow} = useFitLines(raw, content.w, content.h * 0.36, short * 0.1);
  const k = Math.min(1, t / Math.max(0.1, layerSeconds));
  const out = exitAt(t, layerSeconds, K, K.enter * 0.6);
  const drawn = enterAt(t, 0.05, K, 0.45);
  const open = enterAt(t, 0.38, K, 0.5) * out;
  let wordIndex = 0;
  const words = (text: string, base: number) => text.split(/\s+/).filter(Boolean).map((w, j) => {
    const p = enterAt(t, base + wordIndex++ * K.stagger, K);
    return <React.Fragment key={j}>{j > 0 ? ' ' : null}<span style={{display: 'inline-block', opacity: p, transform: `translateY(${(1 - p) * 0.45}em)`}}>{w}</span></React.Fragment>;
  });
  return (
    <AbsoluteFill>
      <Backdrop src={src} from={from} focus={[focusX, focusY]} scale={1.08} x={-1.5 + 3 * k} />
      <MediaCredit src={src} at="bottom" />
      {/* high in the content zone: in classroom footage that is wall and ceiling, people stay below */}
      <div style={{position: 'absolute', left: 0, width: area.width, top: content.y + content.h * 0.3, transform: 'translateY(-50%)'}}>
        <div style={{background: s.color.surface, color: s.color.ink, clipPath: `inset(${(1 - open) * 50}% 0)`,
          padding: `${size * 0.5}px ${area.width - content.x - content.w}px ${size * 0.5}px ${content.x}px`, ...displayType(s, size)}}>
          <div style={{opacity: out, whiteSpace: oneRow ? 'nowrap' : undefined}}>
            {shown.map((line, i) => {
              wordIndex = 0;
              const at = itemTime(itemTimes, i, 0.7 + i * 0.45);
              const parts = splitMark(line, mark);
              if (!parts) return <div key={i}>{words(line, at)}</div>;
              const before = words(parts[0], at);
              const hitAt = at + wordIndex * K.stagger;
              const hit = words(parts[1], hitAt);
              const swept = enterAt(t, hitAt + parts[1].split(/\s+/).length * K.stagger + K.enter * 0.5, K, K.enter * 1.1);
              return (
                <div key={i}>
                  {before}{parts[0].trim() ? ' ' : null}
                  <span style={{position: 'relative', display: 'inline-block', padding: '0 0.14em', margin: '0 -0.14em', ...emphasisType(s)}}>
                    <span {...auditRole('decorative')} style={{position: 'absolute', inset: '0.1em 0 0.04em', background: s.color.accent, borderRadius: s.shape.radius * 0.2,
                      transform: `scaleX(${swept})`, transformOrigin: 'left'}} />
                    <span style={{position: 'relative', color: swept > 0.5 ? s.color.accentInk : s.color.ink}}>{hit}</span>
                  </span>
                  {parts[2].trim() ? ' ' : null}{words(parts[2], hitAt + K.stagger)}
                </div>
              );
            })}
          </div>
        </div>
        <div {...auditRole('decorative')} style={{position: 'absolute', left: 0, right: 0, top: `${50 + 50 * open}%`, height: s.shape.stroke, marginTop: -s.shape.stroke / 2,
          background: s.color.accent, transform: `scaleX(${drawn * out})`, transformOrigin: 'left'}} />
      </div>
    </AbsoluteFill>
  );
};

const Sheet: React.FC<P> = ({lines: raw, mark, itemTimes, layerSeconds, area, src, from, focusX, focusY}) => {
  const s = useStyle();
  const K = s.motion;
  const {content, short} = useKit();
  const t = useSeconds();
  const wide = area.width > area.height;
  const pad = short * 0.05;
  const rule = short * 0.055; // room the accent rule above the text takes
  const box = wide ? {w: content.w * 0.46 - pad, h: content.h - pad} : {w: content.w, h: content.h * 0.42};
  const {size, shown, oneRow} = useFitLines(raw, box.w, box.h - rule, short * 0.104);
  const textH = oneRow ? rule + shown.length * size * 1.2 : box.h;
  const p = enterAt(t, 0, K, 0.7);
  const out = exitAt(t, layerSeconds, K);
  const k = Math.min(1, t / Math.max(0.1, layerSeconds));
  const last = itemTime(itemTimes, shown.length - 1, 0.5 + (shown.length - 1) * 0.35);
  const radius = s.shape.radius * 1.6;
  // Captions are white, so only footage may lie under the caption band.
  // vertical: a paper page; the footage starts full-frame and settles into a rounded window under the text, caption band included.
  // landscape: the paper stands on the left over full-frame footage and ends where the caption band starts.
  const paperW = content.x + box.w + pad, top = content.y + textH + pad;
  const text = (
    <div style={{position: 'absolute', left: content.x, top: content.y, width: box.w, height: wide ? box.h : undefined, display: 'flex', flexDirection: 'column',
      justifyContent: wide ? 'center' : 'flex-start', whiteSpace: oneRow ? 'nowrap' : undefined, color: s.color.ink, opacity: out, ...displayType(s, size)}}>
      <div {...auditRole('decorative')} style={{width: size * 1.3, height: s.shape.stroke, marginBottom: rule - s.shape.stroke, background: s.color.accent,
        transform: `scaleX(${enterAt(t, 0.35, K, K.enter * 1.2)})`, transformOrigin: 'left'}} />
      {shown.map((line, i) => {
        const q = enterAt(t, itemTime(itemTimes, i, 0.5 + i * 0.35), K, K.enter * 1.3);
        const parts = splitMark(line, mark);
        return (
          <div key={i} style={{opacity: q, filter: q < 1 ? `blur(${(1 - q) * size * 0.16}px)` : undefined, transform: `translateY(${(1 - q) * 0.2}em)`}}>
            {parts ? <>{parts[0]}
              <span style={{position: 'relative', display: 'inline-block', ...emphasisType(s)}}>
                <span {...auditRole('decorative')} style={{position: 'absolute', left: 0, right: 0, bottom: '0.06em', height: '0.22em', background: s.color.accent,
                  transform: `scaleX(${enterAt(t, last + K.enter, K, K.enter * 1.2)})`, transformOrigin: 'left'}} />
                <span style={{position: 'relative'}}>{parts[1]}</span>
              </span>{parts[2]}</> : line}
          </div>
        );
      })}
    </div>
  );
  if (wide) return (
    <AbsoluteFill>
      <Backdrop src={src} from={from} focus={[focusX, focusY]} scale={1.1 - 0.06 * k} x={1.5 * p} />
      <MediaCredit src={src} at="bottom" />
      <div style={{position: 'absolute', left: 0, top: 0, width: paperW, height: content.y + content.h, background: s.color.ground,
        borderRadius: `0 0 ${radius}px 0`, transform: `translateX(${(p - 1) * 100}%)`}}>{text}</div>
    </AbsoluteFill>
  );
  return (
    <AbsoluteFill style={{background: s.color.ground}}>
      <Backdrop src={src} from={from} focus={[focusX, focusY]} scale={1.1 - 0.06 * k}
        style={{top: p * top, left: p * content.x, width: area.width - 2 * p * content.x, height: area.height - p * (top + content.x), borderRadius: p * radius}} />
      <MediaCredit src={src} at="bottom" />
      {text}
    </AbsoluteFill>
  );
};

const KeyStatement: React.FC<P> = (p) => (p.layout === 'band' ? <Band {...p} /> : <Sheet {...p} />);

export default defineScene({component: KeyStatement, schema, ownsExit: true});
