// Opening line over full-frame footage. low: white lines rise out of masks at the bottom of the content zone.
// stacked: each line is a light strip of tape, stepped down the top of the frame, unrolled from the left.
import React from 'react';
import {AbsoluteFill, interpolate} from 'remotion';
import {Content, auditRole, enterAt, exitAt, itemTime, itemsAtShape, useKit, useSeconds} from '../../kit';
import {choice, lines, media, numDefault, optText, z, type MotionProps} from '../../motion/schema';
import {useStyle} from '../../styles';
import {defineScene} from '../define';
import {Backdrop, MediaCredit, displayType, emphasisType, splitMark, useFitLines} from '../shared';

const schema = z.object({
  layout: choice('Bố cục', ['low', 'stacked'], 'low', {low: 'Chữ nằm dưới', stacked: 'Chữ xếp tầng'}),
  lines: lines('Các dòng chữ (mỗi dòng một cụm nghĩa)'),
  mark: optText('Cụm từ nhấn (có trong một dòng)'),
  src: media('Hình quay'),
  from: numDefault('Bắt đầu từ giây', 0, {min: 0, step: 0.1}),
  focusX: numDefault('Tâm hình ngang', 0.5, {min: 0, max: 1, step: 0.05}),
  focusY: numDefault('Tâm hình dọc', 0.5, {min: 0, max: 1, step: 0.05}),
  ...itemsAtShape,
});
type P = MotionProps<typeof schema>;

const Low: React.FC<P> = ({lines: raw, mark, itemTimes, layerSeconds, area}) => {
  const s = useStyle();
  const K = s.motion;
  const {content, short} = useKit();
  const t = useSeconds();
  const wide = area.width > area.height;
  const pad = short * 0.04;
  const boxW = (wide ? content.w * 0.62 : content.w) - pad;
  const {size, shown, oneRow} = useFitLines(raw, boxW, content.h * 0.48, short * 0.112);
  const textH = oneRow ? shown.length * size * 1.2 : content.h * 0.5;
  const out = exitAt(t, layerSeconds, K);
  return (
    <AbsoluteFill>
      {/* a local shade centred on the text block, fading out above and below it (landscape: also to the right); the rest of the footage stays untouched */}
      <div {...auditRole('decorative')} style={{position: 'absolute', left: 0, right: 0, top: content.y + content.h - textH - size * 2.2, height: textH + size * 4.2, opacity: enterAt(t, 0, K, 0.8) * out,
        background: `linear-gradient(to bottom, transparent, ${s.color.scrim} 45%, ${s.color.scrim} 62%, transparent)`,
        maskImage: wide ? 'linear-gradient(to right, black 45%, transparent 85%)' : undefined}} />
      <Content style={{display: 'flex', alignItems: 'flex-end', opacity: out}}>
        <div style={{position: 'relative', paddingLeft: pad, marginBottom: size * 0.25, width: boxW, whiteSpace: oneRow ? 'nowrap' : undefined, color: s.color.inkOnMedia, textShadow: `0 2px 26px ${s.color.scrim}`, ...displayType(s, size)}}>
          <div {...auditRole('decorative')} style={{position: 'absolute', left: 0, top: size * 0.16, bottom: size * 0.12, width: s.shape.stroke * 1.5,
            background: s.color.accentOnMedia, transform: `scaleY(${enterAt(t, 0.1, K, K.enter * 1.6)})`, transformOrigin: 'bottom'}} />
          {shown.map((line, i) => {
            const at = itemTime(itemTimes, i, 0.3 + i * 0.3);
            const p = enterAt(t, at, K, K.enter * 1.1);
            const parts = splitMark(line, mark);
            return (
              // the mask is padded so diacritics and the text shadow are not cut
              <div key={i} style={{overflow: 'hidden', padding: '0.24em 0.5em 0.14em', margin: '-0.24em -0.5em -0.14em'}}>
                <div style={{transform: `translateY(${(1 - p) * 125}%)`}}>
                  {parts ? <>{parts[0]}
                    <span style={{position: 'relative', display: 'inline-block', color: s.color.accentOnMedia, ...emphasisType(s)}}>
                      {parts[1]}
                      <span {...auditRole('decorative')} style={{position: 'absolute', left: 0, right: 0, bottom: '0.02em', height: s.shape.stroke, background: s.color.accentOnMedia,
                        transform: `scaleX(${enterAt(t, at + K.enter, K, K.enter * 1.2)})`, transformOrigin: 'left'}} />
                    </span>{parts[2]}</> : line}
                </div>
              </div>
            );
          })}
        </div>
      </Content>
    </AbsoluteFill>
  );
};

const STEP = 0.3, PAD_X = 0.3; // per-line indent and strip side padding, in em

const Stacked: React.FC<P> = ({lines: raw, mark, itemTimes, layerSeconds, area}) => {
  const s = useStyle();
  const K = s.motion;
  const {content, short} = useKit();
  const t = useSeconds();
  const wide = area.width > area.height;
  const boxW = wide ? content.w * 0.6 : content.w;
  const tilt = -2.5;
  const lift = boxW * Math.sin((-tilt * Math.PI) / 180); // the tilted block's right end rises by this much
  const rowH = 1.2 + 0.16; // line + strip padding, in em: the strips touch
  const {size, shown} = useFitLines(raw, boxW, content.h * 0.55, short * 0.112, {wrap: false, lineHeight: rowH, padX: PAD_X + (STEP * (raw.length - 1)) / 2});
  const out = exitAt(t, layerSeconds, K, K.enter * 0.6);
  return (
    <Content>
      <div style={{marginTop: lift, transform: `rotate(${tilt}deg)`, transformOrigin: 'top left', ...displayType(s, size)}}>
        {shown.map((line, i) => {
          const p = enterAt(t, itemTime(itemTimes, i, 0.2 + i * 0.32), K, K.enter * 1.2) * out;
          const parts = splitMark(line, mark);
          return (
            <div key={i} style={{marginLeft: i * STEP * size, marginTop: i ? -1 : 0, whiteSpace: 'nowrap'}}>
              <div style={{display: 'inline-block', padding: `0.08em ${PAD_X}em`, borderRadius: s.shape.radius * 0.2, verticalAlign: 'top',
                background: parts ? s.color.accent : s.color.surface, color: parts ? s.color.accentInk : s.color.ink,
                clipPath: `inset(-2% ${(1 - p) * 102}% -2% -2%)`, transform: `translateX(${(p - 1) * size * 0.8}px)`}}>
                <span style={{opacity: interpolate(p, [0.3, 1], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'})}}>
                  {parts ? <>{parts[0]}<span style={emphasisType(s)}>{parts[1]}</span>{parts[2]}</> : line}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </Content>
  );
};

const OpeningLine: React.FC<P> = (p) => {
  const s = useStyle();
  const t = useSeconds();
  const k = Math.min(1, t / Math.max(0.1, p.layerSeconds));
  // low: slow push in; stacked: the frame settles back from a closer start
  const scale = p.layout === 'low' ? 1.03 + 0.07 * k : 1.04 + 0.1 * (1 - enterAt(t, 0, s.motion, 1.4)) + 0.02 * k;
  return (
    <AbsoluteFill style={{background: s.color.ground}}>
      <Backdrop src={p.src} from={p.from} focus={[p.focusX, p.focusY]} scale={scale} />
      <MediaCredit src={p.src} at={p.layout === 'low' ? 'top' : 'bottom'} />
      {p.layout === 'low' ? <Low {...p} /> : <Stacked {...p} />}
    </AbsoluteFill>
  );
};

export default defineScene({component: OpeningLine, schema, ownsExit: true});
