// A list of peer points, with footage. deal: light cards are dealt in from the right onto the top of the frame, one per point.
// ticks: a paper page; each point gets a box that fills and a check drawn in it; the footage rises from the bottom edge below.
import React from 'react';
import {AbsoluteFill, spring, useVideoConfig} from 'remotion';
import {fitFontSize, useFontsLoaded} from '../../fit';
import {Content, auditRole, enterAt, exitAt, itemTime, itemsAtShape, useKit, useSeconds} from '../../kit';
import {choice, lines, media, numDefault, optText, z, type MotionProps} from '../../motion/schema';
import {useStyle} from '../../styles';
import {defineScene} from '../define';
import {Backdrop, LH, MediaCredit, displayType, emphasisType, splitMark, useFitLines} from '../shared';

const schema = z.object({
  layout: choice('Bố cục', ['deal', 'ticks'], 'deal', {deal: 'Thẻ chia trên hình', ticks: 'Đánh dấu trên nền giấy'}),
  items: lines('Các mục (mỗi dòng một mục)'),
  mark: optText('Cụm từ nhấn (có trong một mục)'),
  src: media('Hình quay'),
  from: numDefault('Bắt đầu từ giây', 0, {min: 0, step: 0.1}),
  focusX: numDefault('Tâm hình ngang', 0.5, {min: 0, max: 1, step: 0.05}),
  focusY: numDefault('Tâm hình dọc', 0.5, {min: 0, max: 1, step: 0.05}),
  ...itemsAtShape,
});
type P = MotionProps<typeof schema>;

/** Font size (never under the size floor) at which every item fits its own box of width x height, the items as shown, and whether
 *  each stays on one row. One row is kept while it costs no more than `keep` of the largest size; `pad` is the room beside the text, in em. */
const useFitItems = (items: string[], width: number, height: number, max: number, pad: number, keep = 0.7) => {
  const s = useStyle();
  const {floor} = useKit();
  const loaded = useFontsLoaded();
  const shown = s.font.upper ? items.map((l) => l.toLocaleUpperCase('vi')) : items;
  const min = Math.ceil(floor);
  if (!loaded) return {size: min, shown, oneRow: true};
  // 6% spare width: the emphasised phrase is set in another face and measured in the display face
  const fit = (wrap: boolean) => Math.min(...shown.map((text) => fitFontSize({text, maxSize: Math.max(max, min), minSize: min, width: width * 0.94, height,
    weight: s.font.displayWeight, family: s.font.display, lineHeight: LH, wrap, padX: pad / 2})));
  const whole = fit(false);
  if (whole >= max * keep) return {size: whole, shown, oneRow: true};
  const wrapped = fit(true);
  // a wrapped size too tall for two rows in the box means the text still sits on one row
  return {size: Math.max(whole, wrapped), shown, oneRow: whole >= wrapped || 2 * wrapped * LH > height + 0.5};
};

/** An item with its emphasised phrase (if it has one): the stroke under the phrase is a background, so the phrase can wrap like any other text. */
const Marked: React.FC<{text: string; mark?: string; drawn: number}> = ({text, mark, drawn}) => {
  const s = useStyle();
  const parts = splitMark(text, mark);
  if (!parts) return <>{text}</>;
  return (
    <>{parts[0]}
      <span style={{...emphasisType(s), backgroundImage: `linear-gradient(${s.color.accent}, ${s.color.accent})`, backgroundRepeat: 'no-repeat',
        backgroundPosition: '0 90%', backgroundSize: `${drawn * 100}% 0.2em`}}>{parts[1]}</span>{parts[2]}</>
  );
};

/** 0 -> 1 with the style's spring (a small overshoot), starting at `at` seconds. */
const useSpringAt = () => {
  const s = useStyle();
  const t = useSeconds();
  const {fps} = useVideoConfig();
  return (at: number) => spring({frame: (t - at) * fps, fps, config: s.motion.spring});
};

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
              <Marked text={text} mark={mark} drawn={enterAt(t, at(i) + K.enter, K, K.enter * 1.2)} />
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
                <Marked text={text} mark={mark} drawn={enterAt(t, at(i) + K.enter, K, K.enter * 1.2)} />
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
