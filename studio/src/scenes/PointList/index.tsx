// A list of peer points, with footage. deal: light cards are dealt in from the right onto the top of the frame, one per point.
// ticks: a paper page; each point gets a box that fills and a check drawn in it; the footage rises from the bottom edge below.
import React from 'react';
import {AbsoluteFill} from 'remotion';
import {Content, auditRole, enterAt, exitAt, itemTime, itemsAtShape, useKit, useSeconds} from '../../kit';
import {choice, media, numDefault, optText, z, type MotionProps} from '../../motion/schema';
import {useStyle} from '../../styles';
import {defineScene} from '../define';
import {Backdrop, LH, Marked, MediaCredit, displayType, firstMarked, useFitItems, useFitLines, useSpringAt} from '../shared';

const schema = z.object({
  layout: choice('Bố cục', ['deal', 'ticks'], 'deal', {deal: 'Thẻ chia trên hình', ticks: 'Đánh dấu trên nền giấy'}),
  items: z.array(z.string()).min(1).max(5).meta({title: 'Các mục (mỗi dòng một mục)', ui: 'lines'}), // lines() with a cap: more than five cannot be read
  mark: optText('Cụm từ nhấn (có trong một mục)'),
  src: media('Hình quay'),
  from: numDefault('Bắt đầu từ giây', 0, {min: 0, step: 0.1}),
  focusX: numDefault('Tâm hình ngang', 0.5, {min: 0, max: 1, step: 0.05}),
  focusY: numDefault('Tâm hình dọc', 0.5, {min: 0, max: 1, step: 0.05}),
  ...itemsAtShape,
});
type P = MotionProps<typeof schema>;

/** When each point appears without voice timing: evenly, all in by about two thirds of the scene. */
const useTimes = (n: number, itemTimes: number[] | undefined, layerSeconds: number) => {
  const step = Math.min(1.1, Math.max(0.3, (layerSeconds - 1.4) / n));
  return (i: number) => itemTime(itemTimes, i, 0.3 + i * step);
};

const TAB = 0.28, PAD = 0.36, GAP = 0.2; // deal: accent tab width, card side padding and gap between cards, in em

const Deal: React.FC<P> = ({items, mark, itemTimes, layerSeconds, area, src, from, focusX, focusY}) => {
  const s = useStyle();
  const K = s.motion;
  const {content, short} = useKit();
  const t = useSeconds();
  const pop = useSpringAt();
  const wide = area.width > area.height;
  const n = items.length;
  const base = short * 0.08, max = wide && n < 3 ? short * 0.1 : base; // two wide columns carry larger type on one row
  const gutter = short * 0.03;
  // vertical: a column of cards down the top of the frame; landscape: one row of cards across the width, each point on up to two rows
  const colW = wide ? (content.w - (n - 1) * gutter) / n : content.w;
  const rows = useFitLines(items, colW, content.h * 0.5 - (n * 0.4 + (n - 1) * GAP) * max, max, {padX: TAB / 2 + PAD});
  const cols = useFitItems(items, colW, 2 * base * LH, max, TAB + 2 * PAD, 0.85);
  const {size, shown, oneRow} = wide ? cols : rows;
  const marked = firstMarked(shown, mark);
  const at = useTimes(n, itemTimes, layerSeconds);
  const out = exitAt(t, layerSeconds, K, K.enter * 0.6);
  const k = Math.min(1, t / Math.max(0.1, layerSeconds));
  return (
    <AbsoluteFill style={{background: s.color.ground}}>
      {/* slow push in around the top edge, which moves heads down, away from the cards */}
      <Backdrop src={src} from={from} focus={[focusX, focusY]} origin={[focusX, 0]} scale={1.04 + 0.05 * k} />
      <MediaCredit src={src} at="bottom" />
      <Content style={{display: 'flex', flexDirection: wide ? 'row' : 'column', alignItems: wide ? 'stretch' : 'flex-start', alignContent: 'flex-start', gap: wide ? gutter : GAP * size,
        height: wide ? undefined : content.h, color: s.color.ink, ...displayType(s, size)}}>
        {shown.map((text, i) => {
          const p = pop(at(i)) * out;
          return (
            <div key={i} style={{position: 'relative', width: wide ? colW : undefined, maxWidth: colW, overflow: 'hidden', borderRadius: s.shape.radius * 0.3, background: s.color.surface,
              padding: `0.2em ${PAD}em 0.2em ${TAB + PAD}em`, whiteSpace: oneRow ? 'nowrap' : undefined, opacity: Math.min(1, Math.max(0, (t - at(i)) / 0.12)) * out,
              transformOrigin: 'left center', transform: `translateX(${(1 - p) * content.w * 0.45}px) rotate(${(1 - p) * 8}deg)`}}>
              <div {...auditRole('decorative')} style={{position: 'absolute', left: 0, top: 0, bottom: 0, width: `${TAB}em`, background: s.color.accent}} />
              <Marked text={text} mark={i === marked ? mark : undefined} drawn={enterAt(t, at(i) + K.enter, K, K.enter * 1.2)} />
            </div>
          );
        })}
      </Content>
    </AbsoluteFill>
  );
};

const BOX = 0.86, ROW = 0.4; // ticks: box side and gap between rows, in em

const Ticks: React.FC<P> = ({items, mark, itemTimes, layerSeconds, area, src, from, focusX, focusY}) => {
  const s = useStyle();
  const K = s.motion;
  const {content, short} = useKit();
  const t = useSeconds();
  const pop = useSpringAt();
  const wide = area.width > area.height;
  const pad = short * 0.05, gutter = short * 0.04;
  const n = items.length;
  const base = short * 0.08, max = wide && n < 3 ? short * 0.1 : base; // two wide columns carry larger type on one row
  const colW = wide ? (content.w - (n - 1) * gutter) / n : content.w;
  const boxH = content.h * 0.42;
  const rows = useFitLines(items, colW, boxH - (n - 1) * ROW * max, max, {padX: (BOX + 0.36) / 2});
  const cols = useFitItems(items, colW, 2 * base * LH, max, BOX + 0.36, 0.85);
  const {size, shown, oneRow} = wide ? cols : rows;
  const marked = firstMarked(shown, mark);
  const textH = wide ? (oneRow ? size * LH : 2 * base * LH) : oneRow ? (n * LH + (n - 1) * ROW) * size : boxH;
  const at = useTimes(n, itemTimes, layerSeconds);
  const out = exitAt(t, layerSeconds, K);
  const k = Math.min(1, t / Math.max(0.1, layerSeconds));
  const top = content.y + textH + pad;
  const radius = s.shape.radius * 1.6;
  return (
    <AbsoluteFill style={{background: s.color.ground}}>
      {/* the footage runs to the frame's edges and through the caption band: captions are white and only footage may lie under them */}
      <Backdrop src={src} from={from} focus={[focusX, focusY]} scale={1.1 - 0.06 * k}
        style={{top, height: area.height - top, borderRadius: `${radius}px ${radius}px 0 0`}} />
      <MediaCredit src={src} at="top" style={{top: top + pad * 0.3, width: content.w - pad * 0.3}} />
      <div style={{position: 'absolute', left: content.x, top: content.y, width: content.w, display: 'flex', flexDirection: wide ? 'row' : 'column', gap: wide ? gutter : `${ROW}em`,
        color: s.color.ink, opacity: out, ...displayType(s, size)}}>
        {shown.map((text, i) => {
          const boxed = pop(at(i));
          const filled = enterAt(t, at(i) + 0.12, K, K.enter * 0.7);
          const checked = enterAt(t, at(i) + 0.2, K, K.enter * 0.9);
          const p = pop(at(i) + 0.08);
          return (
            <div key={i} style={{width: colW, display: 'flex', gap: '0.36em'}}>
              <div {...auditRole('decorative')} style={{position: 'relative', flex: 'none', width: `${BOX}em`, height: `${BOX}em`, marginTop: `${(LH - BOX) / 2}em`, overflow: 'hidden',
                borderRadius: s.shape.radius * 0.25, boxShadow: `inset 0 0 0 ${s.shape.stroke * 0.6}px ${s.color.ink}`, transform: `scale(${boxed})`}}>
                <div style={{position: 'absolute', inset: 0, background: s.color.accent, transform: `scale(${filled})`, borderRadius: `${(1 - filled) * 50}%`}} />
                <svg viewBox="0 0 24 24" style={{position: 'absolute', inset: 0, width: '100%', height: '100%'}}>
                  <path d="M5.5 12.5l4.5 4.5 8.5-10" fill="none" stroke={s.color.accentInk} strokeWidth={3.2} strokeLinecap="round" strokeLinejoin="round"
                    pathLength={1} strokeDasharray={1} strokeDashoffset={1 - checked} opacity={checked > 0 ? 1 : 0} />
                </svg>
              </div>
              {/* the point springs out from its box */}
              <div style={{flex: 1, minWidth: 0, whiteSpace: oneRow ? 'nowrap' : undefined, opacity: Math.min(1, Math.max(0, (t - at(i) - 0.08) / 0.15)),
                transformOrigin: 'left center', transform: `scale(${0.8 + 0.2 * p})`}}>
                <Marked text={text} mark={i === marked ? mark : undefined} drawn={enterAt(t, at(i) + K.enter, K, K.enter * 1.2)} />
              </div>
            </div>
          );
        })}
      </div>
    </AbsoluteFill>
  );
};

const PointList: React.FC<P> = (p) => (p.layout === 'deal' ? <Deal {...p} /> : <Ticks {...p} />);

export default defineScene({component: PointList, schema, ownsExit: true});
