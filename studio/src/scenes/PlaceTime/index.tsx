// Where and when, with footage. pin: a round marker drops onto the top of the frame for the time and for the place, and a light plate
// grows out of each marker in a circle (rows stacked in both formats). sweep: a paper page; a long hand turns round each marker like a clock's and uncovers the row as it passes; the footage fills the frame below.
import React from 'react';
import {AbsoluteFill} from 'remotion';
import {Content, auditRole, enterAt, exitAt, itemTime, itemsAtShape, useKit, useSeconds} from '../../kit';
import {choice, media, numDefault, optText, z, type MotionProps} from '../../motion/schema';
import {useStyle} from '../../styles';
import {defineScene} from '../define';
import {Backdrop, LH, Marked, MediaCredit, displayType, firstMarked, useFitItems, useFitLines, useSpringAt} from '../shared';

const schema = z.object({
  layout: choice('Bố cục', ['pin', 'sweep'], 'pin', {pin: 'Ghim trên hình', sweep: 'Kim quét trên nền giấy'}),
  label: optText('Dòng dẫn (ví dụ: Lịch khai giảng)'),
  time: optText('Thời gian'),
  place: optText('Địa điểm'),
  mark: optText('Cụm từ nhấn (có trong thời gian hoặc địa điểm)'),
  src: media('Hình quay'),
  from: numDefault('Bắt đầu từ giây', 0, {min: 0, step: 0.1}),
  focusX: numDefault('Tâm hình ngang', 0.5, {min: 0, max: 1, step: 0.05}),
  focusY: numDefault('Tâm hình dọc', 0.5, {min: 0, max: 1, step: 0.05}),
  ...itemsAtShape, // one time per row shown, in order: the time (when given), then the place
});
type P = MotionProps<typeof schema>;

type Kind = 'time' | 'place';
/** The rows shown, in order: the time, then the place; an empty one is left out. */
const rowsOf = (p: P): {kind: Kind; text: string}[] =>
  ([['time', p.time], ['place', p.place]] as const).flatMap(([kind, v]) => (v?.trim() ? [{kind, text: v.trim()}] : []));

/** A clock whose hands turn into place, or a map pin that lands, as p goes 0 -> 1. Drawn in the current text colour. */
const Icon: React.FC<{kind: Kind; p: number}> = ({kind, p}) => (
  <svg {...auditRole('decorative')} viewBox="0 0 24 24" width="64%" height="64%" fill="none" stroke="currentColor" strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round">
    {kind === 'time' ? (
      <>
        <circle cx={12} cy={12} r={9.2} />
        <line x1={12} y1={12} x2={12} y2={6.4} transform={`rotate(${(p - 1) * 360} 12 12)`} />
        <line x1={12} y1={12} x2={15.6} y2={14.2} transform={`rotate(${(p - 1) * 60} 12 12)`} />
      </>
    ) : (
      <g transform={`translate(0 ${(p - 1) * 9})`} opacity={Math.min(1, p * 3)}>
        <path d="M12 21.6c-3.3-3.4-6.6-7.1-6.6-11.1a6.6 6.6 0 0 1 13.2 0c0 4-3.3 7.7-6.6 11.1z" />
        <circle cx={12} cy={10.4} r={2.2} />
      </g>
    )}
  </svg>
);

/** The short lead-in above the rows ("Lịch khai giảng"): an accent chip that pops out of its left end. */
const Chip: React.FC<{text: string; p: number; style?: React.CSSProperties}> = ({text, p, style}) => {
  const s = useStyle();
  const {short, floor} = useKit();
  return (
    <div style={{alignSelf: 'flex-start', width: 'fit-content', padding: '0.14em 0.5em', borderRadius: s.shape.radius * 0.4, background: s.color.accent, color: s.color.accentInk,
      fontFamily: s.font.display, fontWeight: s.font.displayWeight, fontSize: Math.max(floor, short * 0.05), lineHeight: LH, letterSpacing: '-0.01em',
      transform: `scale(${p})`, transformOrigin: 'left center', ...style}}>{s.font.upper ? text.toLocaleUpperCase('vi') : text}</div>
  );
};

const BADGE = LH, IN = 0.2, GAP = 0.32, END = 0.46; // marker diameter (one text row), room before it, gap to the text and room after the text, in em

const Pin: React.FC<P> = (props) => {
  const {label, mark, itemTimes, layerSeconds, area, src, from, focusX, focusY} = props;
  const s = useStyle();
  const K = s.motion;
  const {content, short} = useKit();
  const t = useSeconds();
  const pop = useSpringAt();
  const wide = area.width > area.height;
  const rows = rowsOf(props);
  // landscape: the rows keep to the left two thirds, each on one line, clear of a close foreground on the right
  const colW = wide ? content.w * 0.66 : content.w;
  const max = short * (wide ? 0.094 : 0.09);
  // vertical: a row too long for one line at full size takes two lines instead of shrinking
  const {size, shown, oneRow} = useFitItems(rows.length ? rows.map((r) => r.text) : [' '], colW, 2 * max * LH, max, IN + BADGE + GAP + END, wide ? 0.7 : 1);
  const marked = firstMarked(shown, mark);
  const at = (i: number) => itemTime(itemTimes, i, 0.45 + i * 0.7);
  const out = exitAt(t, layerSeconds, K, K.enter * 0.6);
  const k = Math.min(1, t / Math.max(0.1, layerSeconds));
  const fall = content.y + content.h * 0.4; // the marker starts above the frame
  return (
    <AbsoluteFill style={{background: s.color.ground}}>
      {/* slow push in around the top edge, which moves heads down and away from the rows */}
      <Backdrop src={src} from={from} focus={[focusX, focusY]} origin={[focusX, 0]} scale={1.06 + 0.05 * k} />
      <MediaCredit src={src} at="bottom" />
      <Content style={{display: 'flex', flexDirection: 'column', alignItems: 'flex-start', ...displayType(s, size)}}>
        {label?.trim() ? <Chip text={label.trim()} p={pop(0.1) * out} style={{marginBottom: size * 0.22}} /> : null}
        <div style={{display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: size * 0.2}}>
          {rows.map((row, i) => {
            const land = pop(at(i));
            const ring = enterAt(t, at(i) + 0.2, K, 0.55);
            const open = enterAt(t, at(i) + 0.24, K, K.enter * 1.3) * out;
            const disc: React.CSSProperties = {position: 'absolute', left: `${IN}em`, top: '50%', width: `${BADGE}em`, height: `${BADGE}em`, marginTop: `${-BADGE / 2}em`, borderRadius: '50%'};
            return (
              <div key={row.kind} style={{position: 'relative', maxWidth: colW}}>
                <div {...auditRole('decorative')} style={{...disc, boxSizing: 'border-box', border: `${s.shape.stroke * 0.6}px solid ${s.color.accentOnMedia}`,
                  transform: `scale(${1 + 1.6 * ring})`, opacity: ring > 0 ? 1 - ring : 0}} />
                {/* the plate grows out of the marker in a circle */}
                <div style={{padding: `0.2em ${END}em 0.2em ${IN + BADGE + GAP}em`, borderRadius: s.shape.radius * 0.5, background: s.color.surface, color: s.color.ink,
                  whiteSpace: oneRow ? 'nowrap' : undefined, clipPath: `circle(${open * colW * 1.08}px at ${(IN + BADGE / 2) * size}px 50%)`}}>
                  <Marked text={shown[i]} mark={i === marked ? mark : undefined} drawn={enterAt(t, at(i) + 0.24 + K.enter, K, K.enter * 1.2)} />
                </div>
                <div style={{...disc, display: 'flex', alignItems: 'center', justifyContent: 'center', background: s.color.accent, color: s.color.accentInk,
                  opacity: t >= at(i) ? 1 : 0,
                  // on the way out the marker shrinks with the plate's circle, never ahead of it
                  transform: `translateY(${(land - 1) * fall}px) scale(${out < 1 ? Math.min(1, (open * colW * 1.08) / ((BADGE / 2) * size)) : 1})`}}>
                  <Icon kind={row.kind} p={enterAt(t, at(i) + 0.15, K, 0.7)} />
                </div>
              </div>
            );
          })}
        </div>
      </Content>
    </AbsoluteFill>
  );
};

const ROW = 0.3; // sweep: gap between rows, in em

const Sweep: React.FC<P> = (props) => {
  const {label, mark, itemTimes, layerSeconds, area, src, from, focusX, focusY} = props;
  const s = useStyle();
  const K = s.motion;
  const {content, short, floor} = useKit();
  const t = useSeconds();
  const pop = useSpringAt();
  const wide = area.width > area.height;
  const rows = rowsOf(props);
  const texts = rows.length ? rows.map((r) => r.text) : [' '];
  const n = texts.length;
  const pad = short * 0.05, gutter = short * 0.04;
  const max = short * (wide ? 0.094 : 0.09);
  // vertical: rows down the page; landscape: side by side on one line, so the footage keeps most of the height
  const colW = wide && n > 1 ? (content.w - gutter) / 2 : content.w;
  const boxH = content.h * 0.34;
  const down = useFitLines(texts, colW, boxH - (n - 1) * ROW * max, max, {padX: (BADGE + GAP) / 2});
  const across = useFitItems(texts, colW, 2 * max * LH, max, BADGE + GAP, 0.6);
  const {size, shown, oneRow} = wide ? across : down;
  const marked = firstMarked(shown, mark);
  const labelH = label?.trim() ? Math.max(floor, short * 0.05) * (LH + 0.28) + size * 0.24 : 0;
  const textH = wide ? (oneRow ? size : 2 * max) * LH : oneRow ? (n * LH + (n - 1) * ROW) * size : boxH;
  const at = (i: number) => itemTime(itemTimes, i, 0.4 + i * 0.9);
  const out = exitAt(t, layerSeconds, K);
  const k = Math.min(1, t / Math.max(0.1, layerSeconds));
  const top = content.y + labelH + textH + pad;
  const radius = s.shape.radius * 1.6;
  const hand = s.shape.stroke * 0.6;
  return (
    <AbsoluteFill style={{background: s.color.ground}}>
      {/* the footage runs to the frame's sides and bottom, caption band included: captions are white and only footage may lie under them.
          It is already cropped by the page, so it barely moves */}
      <Backdrop src={src} from={from} focus={[focusX, focusY]} scale={1 + 0.04 * k} style={{top, height: area.height - top, borderRadius: `${radius}px ${radius}px 0 0`}} />
      <MediaCredit src={src} at="top" style={{top: top + pad * 0.3, width: content.w - pad * 0.3}} />
      <div style={{position: 'absolute', left: content.x, top: content.y, width: content.w, display: 'flex', flexDirection: 'column', color: s.color.ink, opacity: out, ...displayType(s, size)}}>
        {label?.trim() ? <Chip text={label.trim()} p={pop(0.1)} style={{marginBottom: size * 0.24}} /> : null}
        <div style={{display: 'flex', flexDirection: wide ? 'row' : 'column', gap: wide ? gutter : `${ROW}em`}}>
          {rows.map((row, i) => {
            // a long hand turns round the marker from twelve o'clock, slows as it crosses the row and uncovers what it has passed
            const swept = enterAt(t, at(i) + 0.15, K, 0.9);
            const deg = swept < 0.2 ? swept * 360 : 72 + ((swept - 0.2) / 0.8) * (oneRow ? 52 : 85);
            const mask = swept < 1 ? `conic-gradient(from 0deg at ${-(GAP + BADGE / 2) * size}px ${(BADGE / 2) * size}px, black ${deg}deg, transparent ${deg}deg)` : undefined;
            return (
              <div key={row.kind} style={{display: 'flex', gap: `${GAP}em`, width: colW, whiteSpace: oneRow ? 'nowrap' : undefined}}>
                <div style={{position: 'relative', flex: 'none', width: `${BADGE}em`, height: `${BADGE}em`}}>
                  <div {...auditRole('decorative')} style={{position: 'absolute', left: '50%', top: '50%', width: hand, height: '5em', marginLeft: -hand / 2, borderRadius: hand,
                    background: s.color.ink, transformOrigin: '50% 0', transform: `rotate(${deg - 180}deg)`, opacity: Math.max(0, Math.min(1, swept * 6, (1 - swept) * 5))}} />
                  <div style={{position: 'absolute', inset: 0, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center',
                    background: s.color.accent, color: s.color.accentInk, transform: `scale(${pop(at(i))})`}}>
                    <Icon kind={row.kind} p={enterAt(t, at(i) + 0.05, K, 0.7)} />
                  </div>
                </div>
                <div style={{flex: 1, minWidth: 0, opacity: swept > 0 ? 1 : 0, WebkitMaskImage: mask, maskImage: mask}}>
                  <Marked text={shown[i]} mark={i === marked ? mark : undefined} drawn={enterAt(t, at(i) + 1, K, K.enter * 1.2)} />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </AbsoluteFill>
  );
};

const PlaceTime: React.FC<P> = (p) => (p.layout === 'pin' ? <Pin {...p} /> : <Sweep {...p} />);

export default defineScene({component: PlaceTime, schema, ownsExit: true});
