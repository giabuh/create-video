// Proof: real footage fills the frame and carries one line of text. stamp: an accent label is stamped onto the top of the frame and the picture
// takes the knock. typed: viewfinder corners lock onto the frame, then a white line is typed low in it, character by character.
import React from 'react';
import {AbsoluteFill} from 'remotion';
import {Content, auditRole, enterAt, exitAt, useKit, useSeconds} from '../../kit';
import {choice, media, numDefault, optText, z, type MotionProps} from '../../motion/schema';
import {useStyle} from '../../styles';
import {defineScene} from '../define';
import {Backdrop, Marked, MediaCredit, displayType, emphasisType, splitMark, useFitLines, useSpringAt} from '../shared';

const schema = z.object({
  layout: choice('Bố cục', ['stamp', 'typed'], 'stamp', {stamp: 'Nhãn đóng dấu', typed: 'Chú thích gõ chữ'}),
  text: z.string().min(1).max(80).meta({title: 'Chú thích cho hình (một câu ngắn)'}), // one line of information: longer than this cannot stay large
  mark: optText('Cụm từ nhấn (có trong câu)'),
  src: media('Hình quay'),
  from: numDefault('Bắt đầu từ giây', 0, {min: 0, step: 0.1}),
  focusX: numDefault('Tâm hình ngang', 0.5, {min: 0, max: 1, step: 0.05}),
  focusY: numDefault('Tâm hình dọc', 0.5, {min: 0, max: 1, step: 0.05}),
});
type P = MotionProps<typeof schema>;

const clamp = (v: number) => Math.min(1, Math.max(0, v));

const PAD = 0.42, TILT = -2.5; // stamp: label side padding in em, tilt in degrees
const HIT_AT = 0.35, FALL = 0.2; // the label starts to fall, and lands FALL seconds later

const Stamp: React.FC<P> = ({text, mark, layerSeconds, area, src, from, focusX, focusY}) => {
  const s = useStyle();
  const K = s.motion;
  const {content, short} = useKit();
  const t = useSeconds();
  const wide = area.width > area.height;
  // landscape: one large row across the top; vertical: up to three rows on the calm top of the frame
  const boxW = content.w * 0.96; // the tilted label needs a little room
  const {size, shown, oneRow} = useFitLines([text], boxW, content.h * (wide ? 0.2 : 0.3), short * (wide ? 0.105 : 0.095), {padX: PAD});
  const fall = clamp((t - HIT_AT) / FALL) ** 3; // accelerates into the frame
  const since = t - HIT_AT - FALL;
  const knock = since >= 0 ? Math.exp(-since * 9) : 0; // what the impact leaves, dying out
  const ring = clamp(since / 0.45);
  const out = exitAt(t, layerSeconds, K, K.enter * 0.6);
  const k = Math.min(1, t / Math.max(0.1, layerSeconds));
  const radius = s.shape.radius * 0.3;
  return (
    <AbsoluteFill style={{background: s.color.ground}}>
      {/* slow push in around the top edge, which moves heads down, away from the label; the picture jumps a little when the stamp lands */}
      <Backdrop src={src} from={from} focus={[focusX, focusY]} origin={[focusX, 0]} scale={1.03 + 0.05 * k + 0.014 * knock} />
      <MediaCredit src={src} at="bottom" />
      <Content style={{color: s.color.accentInk, ...displayType(s, size)}}>
        <div style={{position: 'relative', display: 'inline-block', maxWidth: boxW, marginTop: '0.3em', whiteSpace: oneRow ? 'nowrap' : undefined,
          opacity: clamp((t - HIT_AT) / 0.08) * out, transform: `rotate(${TILT - (1 - fall) * 7 + knock * 1.2}deg) scale(${(1 + 1.7 * (1 - fall)) * (1 - 0.05 * knock) * (0.9 + 0.1 * out)})`}}>
          <div {...auditRole('decorative')} style={{position: 'absolute', inset: `${-ring * 0.45}em`, borderRadius: radius + ring * size * 0.45,
            border: `${s.shape.stroke * 0.6}px solid ${s.color.accent}`, opacity: since >= 0 ? 1 - ring : 0}} />
          <div style={{padding: `0.16em ${PAD}em`, borderRadius: radius, background: s.color.accent, outline: `${s.shape.stroke * 0.3}px solid ${s.color.accentInk}`, outlineOffset: '-0.14em'}}>
            <Marked text={shown[0]} mark={mark} stroke={s.color.surface} drawn={enterAt(t, HIT_AT + FALL + 0.15, K, K.enter * 1.2)} />
          </div>
        </div>
      </Content>
    </AbsoluteFill>
  );
};

const TYPE_AT = 0.6;

const Typed: React.FC<P> = ({text, mark, layerSeconds, area, src, from, focusX, focusY}) => {
  const s = useStyle();
  const K = s.motion;
  const {content, short} = useKit();
  const t = useSeconds();
  const lock = useSpringAt();
  const wide = area.width > area.height;
  const pad = short * 0.045, arm = short * 0.07, thick = s.shape.stroke * 0.75;
  // vertical: the strip between the heads and the caption band; landscape: the lower right, where the frame is usually calm
  const boxW = (wide ? content.w * 0.72 : content.w) - 2 * pad;
  const {size, shown, oneRow} = useFitLines([text], boxW, content.h * (wide ? 0.3 : 0.22) - pad, short * (wide ? 0.1 : 0.09));
  const line = shown[0].normalize('NFC');
  const parts = splitMark(line, mark?.normalize('NFC')) ?? [line, '', ''];
  const total = line.length;
  const typing = clamp((t - TYPE_AT) / Math.min(1.5, Math.max(0.5, total * 0.045)));
  const n = Math.floor(typing * total);
  const out = exitAt(t, layerSeconds, K);
  const k = Math.min(1, t / Math.max(0.1, layerSeconds));
  // the caret stays while typing, blinks a few times, then leaves
  const rest = t - TYPE_AT - Math.min(1.5, Math.max(0.5, total * 0.045));
  const caretOn = t >= TYPE_AT - 0.2 && (rest < 0 || (rest < 1.4 && Math.floor(rest / 0.28) % 2 === 1));
  const caret = (
    // an empty inline span: unlike an inline block it adds no place where the row may break
    <span {...auditRole('decorative')} style={{position: 'relative'}}>
      <span style={{position: 'absolute', left: '0.05em', top: '0.14em', height: '0.95em', width: '0.09em', background: s.color.accentOnMedia, opacity: caretOn ? 1 : 0}} />
    </span>
  );
  // the untyped rest keeps its place (hidden), so rows never reflow while the line is typed
  const seg = (part: string, start: number, last: boolean, marked = false) => {
    const shownN = Math.min(part.length, Math.max(0, n - start));
    const here = n >= start && (n < start + part.length || (last && n >= total));
    return (
      <>
        <span style={marked ? {backgroundImage: `linear-gradient(${s.color.accentOnMedia}, ${s.color.accentOnMedia})`, backgroundRepeat: 'no-repeat', backgroundPosition: '0 96%', backgroundSize: '100% 0.07em'} : undefined}>{part.slice(0, shownN)}</span>
        {here ? caret : null}
        <span style={{visibility: 'hidden'}}>{part.slice(shownN)}</span>
      </>
    );
  };
  const corners: [boolean, boolean][] = [[false, false], [true, false], [true, true], [false, true]]; // [right, bottom], clockwise from the top left
  return (
    <AbsoluteFill style={{background: s.color.ground}}>
      {/* push in around the bottom edge, which lifts heads away from the text; vertical starts closer because the text sits mid-frame there */}
      <Backdrop src={src} from={from} focus={[focusX, focusY]} origin={[focusX, 1]} scale={(wide ? 1.05 : 1.12) + 0.05 * k} />
      <MediaCredit src={src} at="top" style={{top: content.y + pad, width: content.w - pad}} />
      <Content style={{opacity: out}}>
        {corners.map(([right, bottom], i) => {
          const p = lock(0.1 + i * K.stagger);
          const off = (1 - p) * short * 0.05; // each corner closes in from outside and locks
          return (
            <div key={i} {...auditRole('decorative')} style={{position: 'absolute', [right ? 'right' : 'left']: -off, [bottom ? 'bottom' : 'top']: -off, width: arm, height: arm,
              opacity: clamp((t - 0.1 - i * K.stagger) / 0.1), filter: `drop-shadow(0 0 ${thick}px ${s.color.scrim})`}}>
              <div style={{position: 'absolute', [right ? 'right' : 'left']: 0, [bottom ? 'bottom' : 'top']: 0, width: '100%', height: thick, background: s.color.inkOnMedia}} />
              <div style={{position: 'absolute', [right ? 'right' : 'left']: 0, [bottom ? 'bottom' : 'top']: 0, width: thick, height: '100%', background: s.color.inkOnMedia}} />
            </div>
          );
        })}
        <div style={{position: 'absolute', bottom: pad, [wide ? 'right' : 'left']: pad, width: boxW, textAlign: wide ? 'right' : 'left', whiteSpace: oneRow ? 'nowrap' : undefined,
          color: s.color.inkOnMedia, textShadow: `0 0.03em 0.08em ${s.color.scrim}, 0 0.06em 0.4em ${s.color.scrim}`, /* no shade over the footage: the shadow carries the text */ ...displayType(s, size)}}>
          {seg(parts[0], 0, !parts[1] && !parts[2])}
          {parts[1] ? <span style={{color: s.color.accentOnMedia, ...emphasisType(s)}}>{seg(parts[1], parts[0].length, !parts[2], true)}</span> : null}
          {parts[2] ? seg(parts[2], parts[0].length + parts[1].length, true) : null}
        </div>
      </Content>
    </AbsoluteFill>
  );
};

const ProofShot: React.FC<P> = (p) => (p.layout === 'stamp' ? <Stamp {...p} /> : <Typed {...p} />);

export default defineScene({component: ProofShot, schema, ownsExit: true});
