// The closing call to action: one action, with footage. pill: a dot lands low in the frame and stretches into a light pill; its arrow keeps nudging
// and the pill is pressed once. page: the accent colour floods the top of the frame from a corner and the action lands on it; the footage fills the rest.
import React from 'react';
import {AbsoluteFill} from 'remotion';
import {Content, auditRole, enterAt, exitAt, useKit, useSeconds} from '../../kit';
import {choice, media, numDefault, optText, z, type MotionProps} from '../../motion/schema';
import {useStyle} from '../../styles';
import {defineScene} from '../define';
import {Backdrop, clamp, Marked, MediaCredit, displayType, useFitLines, useSpringAt} from '../shared';

const schema = z.object({
  layout: choice('Bố cục', ['pill', 'page'], 'pill', {pill: 'Nút trên hình', page: 'Trang kết màu nhấn'}),
  text: z.string().min(1).max(60).meta({title: 'Lời kêu gọi (một hành động)'}), // one action: longer than this is no longer a call
  mark: optText('Cụm từ nhấn (có trong câu)'),
  src: media('Hình quay'),
  from: numDefault('Bắt đầu từ giây', 0, {min: 0, step: 0.1}),
  focusX: numDefault('Tâm hình ngang', 0.5, {min: 0, max: 1, step: 0.05}),
  focusY: numDefault('Tâm hình dọc', 0.5, {min: 0, max: 1, step: 0.05}),
});
type P = MotionProps<typeof schema>;

/** An arrow whose line is drawn by `drawn` (0 -> 1); sized by its box. */
const Arrow: React.FC<{color: string; drawn: number; style?: React.CSSProperties}> = ({color, drawn, style}) => (
  <svg viewBox="0 0 24 24" style={style}>
    <path d="M4 12h15M13 5.5l6.5 6.5-6.5 6.5" fill="none" stroke={color} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round"
      pathLength={1} strokeDasharray={1} strokeDashoffset={1 - drawn} opacity={drawn > 0 ? 1 : 0} />
  </svg>
);

const DISC = 1.25, PAD_L = 0.55, GAP = 0.3, PAD_R = 0.24, PAD_Y = 0.16, DOT = 0.85; // pill: arrow disc, paddings and the first dot's radius, in em
const DOT_AT = 0.3, OPEN_AT = 0.52;

const Pill: React.FC<P> = ({text, mark, layerSeconds, area, src, from, focusX, focusY}) => {
  const s = useStyle();
  const K = s.motion;
  const {content, short} = useKit();
  const t = useSeconds();
  const pop = useSpringAt();
  const wide = area.width > area.height;
  // vertical: the strip between the heads and the caption band; landscape: the lower right, where the frame is usually calm
  const boxW = wide ? content.w * 0.8 : content.w;
  const {size, shown, oneRow} = useFitLines([text], boxW, content.h * (wide ? 0.3 : 0.22), short * (wide ? 0.1 : 0.092), {padX: (DISC + PAD_L + GAP + PAD_R) / 2});
  const open = enterAt(t, OPEN_AT, K, K.enter);
  const lettered = enterAt(t, OPEN_AT + K.enter * 0.5, K, K.enter * 0.8);
  const disc = pop(OPEN_AT + K.enter * 0.8);
  const pressAt = OPEN_AT + K.enter + 0.9;
  const u = (t - pressAt) / 0.3;
  const press = u > 0 && u < 1 ? Math.sin(Math.PI * u) : 0; // pressed once, like a finger tap
  const ripple = clamp((t - pressAt - 0.12) / 0.5);
  const nudge = (1 - Math.cos((Math.max(0, t - OPEN_AT - K.enter) * 2 * Math.PI) / 1.1)) / 2;
  const out = exitAt(t, layerSeconds, K, K.enter * 0.6);
  const k = Math.min(1, t / Math.max(0.1, layerSeconds));
  const shut = `calc((50% - ${DOT}em) * ${1 - open})`;
  const round = Math.min(DOT * size, s.shape.radius * 4); // corner radius: a full pill in a round style, a rounded button in a square one
  return (
    <AbsoluteFill style={{background: s.color.ground}}>
      {/* push in around the bottom edge, which lifts heads away from the pill; vertical starts closer because the pill is taller there */}
      <Backdrop src={src} from={from} focus={[focusX, focusY]} origin={[focusX, 1]} scale={(wide ? 1.08 : 1.14) + 0.05 * k} />
      <MediaCredit src={src} at="top" />
      <Content style={{display: 'flex', alignItems: 'flex-end', justifyContent: wide ? 'flex-end' : 'flex-start', color: s.color.ink, ...displayType(s, size)}}>
        <div style={{position: 'relative', width: oneRow ? undefined : boxW, maxWidth: boxW, opacity: out, transform: `scale(${pop(DOT_AT) * (1 - 0.045 * press) * (0.92 + 0.08 * out)})`}}>
          <div {...auditRole('decorative')} style={{position: 'absolute', inset: `${-ripple * 0.5}em`, borderRadius: round + ripple * 0.5 * size,
            border: `${s.shape.stroke * 0.6}px solid ${s.color.surface}`, opacity: ripple > 0 ? 1 - ripple : 0}} />
          {/* the pill starts as a dot at its centre and stretches out to its full size */}
          <div style={{display: 'flex', alignItems: 'center', gap: `${GAP}em`, padding: `${PAD_Y}em ${PAD_R}em ${PAD_Y}em ${PAD_L}em`, minHeight: `${2 * DOT}em`, boxSizing: 'border-box',
            background: s.color.surface, borderRadius: round, clipPath: `inset(${shut} ${shut} round ${round}px)`}}>
            <div {...auditRole('cta')} style={{flex: 1, minWidth: 0, whiteSpace: oneRow ? 'nowrap' : undefined, opacity: lettered, transform: `scale(${0.9 + 0.1 * lettered})`, transformOrigin: 'left center'}}>
              <Marked text={shown[0]} mark={mark} drawn={enterAt(t, OPEN_AT + K.enter * 1.3, K, K.enter * 1.2)} />
            </div>
            <div {...auditRole('decorative')} style={{flex: 'none', width: `${DISC}em`, height: `${DISC}em`, borderRadius: '50%', background: s.color.accent, transform: `scale(${disc})`}}>
              <Arrow color={s.color.accentInk} drawn={enterAt(t, OPEN_AT + K.enter, K, K.enter * 0.8)} style={{width: '100%', height: '100%', transform: `translateX(${nudge * 9}%) scale(0.66)`}} />
            </div>
          </div>
        </div>
      </Content>
    </AbsoluteFill>
  );
};

const FLOOD_AT = 0.1, LAND_AT = 0.45, ARROW = 0.95; // page: timings in seconds; the arrow's width in em

const Page: React.FC<P> = ({text, mark, layerSeconds, area, src, from, focusX, focusY}) => {
  const s = useStyle();
  const K = s.motion;
  const {content, short} = useKit();
  const t = useSeconds();
  const pop = useSpringAt();
  const wide = area.width > area.height;
  const pad = short * 0.045;
  const {size, shown, oneRow} = useFitLines([text], content.w, content.h * (wide ? 0.2 : 0.36), short * 0.115, {padX: ARROW / 2 + 0.1});
  const flood = enterAt(t, FLOOD_AT, K, K.enter * 1.5);
  const land = pop(LAND_AT);
  const nudge = (1 - Math.cos((Math.max(0, t - LAND_AT - 0.8) * 2 * Math.PI) / 1.1)) / 2;
  const out = exitAt(t, layerSeconds, K);
  const k = Math.min(1, t / Math.max(0.1, layerSeconds));
  return (
    <AbsoluteFill style={{background: s.color.ground, display: 'flex', flexDirection: 'column'}}>
      <div style={{position: 'relative', flex: 'none', padding: `${content.y}px ${area.width - content.x - content.w}px ${pad}px ${content.x}px`}}>
        {/* the accent floods in as a circle growing from the top left corner, and draws back into it with the text on the way out */}
        <div {...auditRole('decorative')} style={{position: 'absolute', inset: 0, background: s.color.accent, clipPath: `circle(${flood * out * 150}% at 0 0)`}} />
        <div {...auditRole('cta')} style={{position: 'relative', whiteSpace: oneRow ? 'nowrap' : undefined, color: s.color.accentInk, opacity: clamp((t - LAND_AT) / 0.1) * out,
          transformOrigin: 'left center', transform: `scale(${1.25 - 0.25 * land})`, ...displayType(s, size)}}>
          <Marked text={shown[0]} mark={mark} stroke={s.color.surface} drawn={enterAt(t, LAND_AT + K.enter, K, K.enter * 1.2)} />
          {/* a no-break space keeps the arrow on the last row with the last word */}
          {'\u00a0'}<Arrow color={s.color.accentInk} drawn={enterAt(t, LAND_AT + 0.4, K, K.enter)}
            style={{display: 'inline-block', width: `${ARROW}em`, height: `${ARROW}em`, verticalAlign: '-0.14em', transform: `translateX(${nudge * 10}%)`}} />
        </div>
      </div>
      {/* the footage runs to the frame's edges and through the caption band: captions are white and only footage may lie under them */}
      <div style={{position: 'relative', flex: 1, minHeight: 0}}>
        <Backdrop src={src} from={from} focus={[focusX, focusY]} scale={1.1 - 0.06 * k} />
        <MediaCredit src={src} at="top" style={{left: 0, top: pad * 0.4, width: content.x + content.w, height: undefined}} />
      </div>
    </AbsoluteFill>
  );
};

const ActionCall: React.FC<P> = (p) => (p.layout === 'pill' ? <Pill {...p} /> : <Page {...p} />);

export default defineScene({component: ActionCall, schema, ownsExit: true});
