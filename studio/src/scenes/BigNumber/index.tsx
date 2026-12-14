// One number as the hero, with footage. roll: an accent tile springs open at the top of the frame, its digits roll like a counter,
// and the label slides out from under the tile. fill: a paper page; the numeral is drawn in outline and fills up like a gauge;
// the footage runs to the frame's edges below.
import React from 'react';
import {AbsoluteFill} from 'remotion';
import {useFontsLoaded, widthOf} from '../../fit';
import {auditRole, enterAt, exitAt, itemTime, itemsAtShape, useKit, useSeconds} from '../../kit';
import {choice, media, numDefault, optText, z, type MotionProps} from '../../motion/schema';
import {useStyle} from '../../styles';
import {defineScene} from '../define';
import {Backdrop, LH, Marked, MediaCredit, displayType, firstMarked, useFitLines, useSpringAt} from '../shared';

const schema = z.object({
  layout: choice('Bố cục', ['roll', 'fill'], 'roll', {roll: 'Số lăn trên hình', fill: 'Số đổ đầy trên nền giấy'}),
  value: z.string().min(1).max(10).meta({title: 'Con số (viết đúng như sẽ hiện)'}), // longer than ten characters is no longer a big number
  unit: z.string().max(12).optional().meta({title: 'Đơn vị (đứng cạnh con số)'}),
  label: z.array(z.string()).min(1).max(2).meta({title: 'Con số nói về điều gì (tối đa hai dòng)', ui: 'lines'}),
  mark: optText('Cụm từ nhấn (có trong một dòng)'),
  src: media('Hình quay'),
  from: numDefault('Bắt đầu từ giây', 0, {min: 0, step: 0.1}),
  focusX: numDefault('Tâm hình ngang', 0.5, {min: 0, max: 1, step: 0.05}),
  focusY: numDefault('Tâm hình dọc', 0.5, {min: 0, max: 1, step: 0.05}),
  ...itemsAtShape, // itemTimes[0]: the number, itemTimes[1]: the label
});
type P = MotionProps<typeof schema>;

const NLH = 1.1, UNIT = 0.36, GAP = 0.1; // numeral line height; unit size and the gap before it, in em of the numeral

/** The value and unit as shown, and the width of the numeral row in em of the numeral size (0 until the fonts are ready). */
const useNumeral = (value: string, unit?: string) => {
  const s = useStyle();
  const loaded = useFontsLoaded();
  const up = (x: string) => (s.font.upper ? x.toLocaleUpperCase('vi') : x);
  const v = up(value.trim()), u = up(unit?.trim() ?? '');
  const em = (x: string) => widthOf(x, 1000, s.font.displayWeight, s.font.display) / 1000;
  const own = loaded ? em(v) : 0; // the value alone
  return {v, u, own, width: own + (loaded && u ? GAP + em(u) * UNIT : 0)};
};

const Unit: React.FC<{text: string; scale: number}> = ({text, scale}) => (
  <span style={{display: 'inline-block', fontSize: UNIT + 'em', marginLeft: GAP / UNIT + 'em', transform: 'scale(' + scale + ')', transformOrigin: 'left bottom'}}>{text}</span>
);

const ROLL = 6; // digits that pass through a column before its own digit lands

const Roll: React.FC<P> = ({value, unit, label, mark, itemTimes, layerSeconds, area, src, from, focusX, focusY}) => {
  const s = useStyle();
  const K = s.motion;
  const {content, short} = useKit();
  const t = useSeconds();
  const pop = useSpringAt();
  const wide = area.width > area.height;
  const padX = 0.16, padY = 0.03; // tile padding, in em of the numeral
  const {v, u, width} = useNumeral(value, unit);
  // vertical: the tile may take the whole width; landscape: at most 45% of it, the label sits beside it
  const num = width ? Math.min(short * (wide ? 0.25 : 0.3), ((wide ? content.w * 0.45 : content.w) / (width + 2 * padX)) * 0.97) : short * 0.1;
  const tileW = (width + 2 * padX) * num, tileH = (NLH + 2 * padY) * num;
  const lab = 0.34; // label side padding, in em of the label
  const labH = Math.max(wide ? tileH : 0, 2.4 * short * 0.08 * LH); // landscape: a short tile (a long number) does not squeeze the label
  const {size, shown, oneRow} = useFitLines(label, wide ? content.w - tileW : content.w, labH, short * (wide ? 0.09 : 0.08), {padX: lab});
  const marked = firstMarked(shown, mark);
  const at = itemTime(itemTimes, 0, 0.25), labelAt = itemTime(itemTimes, 1, at + K.enter * 1.8);
  const out = exitAt(t, layerSeconds, K, K.enter * 0.6);
  const k = Math.min(1, t / Math.max(0.1, layerSeconds));
  const chars = [...v];
  const slid = enterAt(t, labelAt, K, K.enter * 1.1);
  const radius = s.shape.radius * 0.4;
  return (
    <AbsoluteFill style={{background: s.color.ground}}>
      {/* slow push in around the top edge, which moves heads down, away from the tile */}
      <Backdrop src={src} from={from} focus={[focusX, focusY]} origin={[focusX, 0]} scale={1.04 + 0.05 * k} />
      <MediaCredit src={src} at="bottom" />
      <div style={{position: 'absolute', left: content.x, top: content.y, width: content.w, display: 'flex', flexDirection: wide ? 'row' : 'column', alignItems: 'flex-start', opacity: out}}>
        <div style={{position: 'relative', zIndex: 1, flex: 'none', display: 'flex', alignItems: 'baseline', padding: padY + 'em ' + padX + 'em', borderRadius: radius, background: s.color.accent, color: s.color.accentInk,
          whiteSpace: 'nowrap', transformOrigin: 'left top', transform: 'scale(' + pop(at - 0.15) + ')', ...displayType(s, num), lineHeight: NLH}}>
          {chars.map((c, i) => {
            if (!/\d/.test(c)) return <span key={i} style={{display: 'inline-block', whiteSpace: 'pre', transform: 'scale(' + pop(at + K.enter + i * K.stagger) + ')'}}>{c}</span>;
            // the column is a window one digit high: lower digits pass through it until this one lands
            const p = enterAt(t, at + i * K.stagger * 1.5, K, K.enter * 2.2);
            return (
              <span key={i} style={{position: 'relative', display: 'inline-block', clipPath: 'inset(0)'}}>
                <span style={{position: 'relative', display: 'block', transform: 'translateY(' + (1 - p) * ROLL * 100 + '%)'}}>
                  {Array.from({length: ROLL}, (_, j) => (
                    <span key={j} {...auditRole('decorative')} aria-hidden style={{position: 'absolute', left: 0, right: 0, top: -(j + 1) * 100 + '%', textAlign: 'center'}}>{(Number(c) + 10 * ROLL - j - 1) % 10}</span>
                  ))}
                  {c}
                </span>
              </span>
            );
          })}
          {u ? <Unit text={u} scale={pop(at + K.enter * 1.4)} /> : null}
        </div>
        {/* the label is a drawer under the tile (vertical) or beside it (landscape) */}
        <div style={{overflow: 'hidden', ...(wide ? {minHeight: tileH, marginLeft: -radius, display: 'flex'} : {marginTop: -radius})}}>
          <div style={{display: 'flex', flexDirection: 'column', justifyContent: 'center', boxSizing: 'border-box', background: s.color.surface, color: s.color.ink,
            maxWidth: wide ? content.w - tileW + radius : content.w, whiteSpace: oneRow ? 'nowrap' : undefined,
            padding: wide ? '0.1em ' + lab + 'em 0.1em calc(' + lab + 'em + ' + radius + 'px)' : 'calc(0.14em + ' + radius + 'px) ' + lab + 'em 0.16em',
            borderRadius: wide ? '0 ' + radius + 'px ' + radius + 'px 0' : '0 0 ' + radius + 'px ' + radius + 'px',
            transform: wide ? 'translateX(' + (slid - 1) * 100 + '%)' : 'translateY(' + (slid - 1) * 100 + '%)', ...displayType(s, size)}}>
            {shown.map((line, i) => (
              <div key={i}><Marked text={line} mark={i === marked ? mark : undefined} drawn={enterAt(t, labelAt + K.enter, K, K.enter * 1.2)} /></div>
            ))}
          </div>
        </div>
      </div>
    </AbsoluteFill>
  );
};

const Fill: React.FC<P> = ({value, unit, label, mark, itemTimes, layerSeconds, area, src, from, focusX, focusY}) => {
  const s = useStyle();
  const K = s.motion;
  const {content, short} = useKit();
  const t = useSeconds();
  const pop = useSpringAt();
  const wide = area.width > area.height;
  const pad = short * 0.04, gutter = short * 0.05;
  const {v, u, own, width} = useNumeral(value, unit);
  const num = width ? Math.min(short * 0.25, ((wide ? content.w * 0.5 : content.w) / width) * 0.97) : short * 0.1;
  const numW = width * num, numH = NLH * num;
  // vertical: the label sits under the numeral; landscape: beside it, on up to two rows
  const labH = wide ? numH : 2 * short * 0.078 * LH;
  const {size, shown, oneRow} = useFitLines(label, wide ? content.w - numW - gutter : content.w, labH, short * (wide ? 0.1 : 0.078));
  const marked = firstMarked(shown, mark);
  const textH = wide ? numH : numH + (oneRow ? shown.length * size * LH : labH);
  const at = itemTime(itemTimes, 0, 0.3), dur = K.enter * 2.4, labelAt = itemTime(itemTimes, 1, at + dur * 0.8);
  const outlined = enterAt(t, at - 0.2, K, K.enter * 0.6);
  const lin = Math.min(1, Math.max(0, (t - at) / dur));
  const level = lin * lin * (3 - 2 * lin); // how far the ink has risen in the numeral: a steady pour, not the style's quick ease
  const out = exitAt(t, layerSeconds, K);
  const k = Math.min(1, t / Math.max(0.1, layerSeconds));
  const top = content.y + textH + pad;
  const radius = s.shape.radius * 1.6;
  return (
    <AbsoluteFill style={{background: s.color.ground}}>
      {/* the footage runs to the frame's edges and through the caption band: captions are white and only footage may lie under them */}
      <Backdrop src={src} from={from} focus={[focusX, focusY]} scale={1.1 - 0.06 * k}
        style={{top, height: area.height - top, borderRadius: radius + 'px ' + radius + 'px 0 0'}} />
      <MediaCredit src={src} at="top" style={{top: top + pad * 0.3, width: content.w - pad * 0.3}} />
      <div style={{position: 'absolute', left: content.x, top: content.y, width: content.w, display: 'flex', flexDirection: wide ? 'row' : 'column', alignItems: wide ? 'center' : 'flex-start',
        gap: wide ? gutter : 0, color: s.color.ink, opacity: out}}>
        <div style={{position: 'relative', flex: 'none', whiteSpace: 'nowrap', ...displayType(s, num), lineHeight: NLH}}>
          {/* the outline is the empty gauge; the same numeral in ink is uncovered from the bottom up */}
          <span {...auditRole('decorative')} aria-hidden style={{opacity: outlined, color: s.color.ground, WebkitTextStroke: s.shape.stroke * 0.5 + 'px ' + s.color.ink}}>{v}</span>
          <span style={{position: 'absolute', left: 0, top: 0, clipPath: 'inset(' + (1 - level) * 100 + '% 0 0 0)'}}>{v}</span>
          <span {...auditRole('decorative')} style={{position: 'absolute', left: 0, width: own * num, top: (1 - level) * 100 + '%', height: s.shape.stroke, marginTop: -s.shape.stroke / 2,
            background: s.color.accent, opacity: level > 0 && level < 1 ? 1 : 0}} />
          {u ? <Unit text={u} scale={pop(at + dur * 0.85)} /> : null}
        </div>
        <div style={{whiteSpace: oneRow ? 'nowrap' : undefined, ...displayType(s, size)}}>
          {shown.map((line, i) => {
            // each line settles in from a stretch
            const q = enterAt(t, labelAt + i * K.stagger * 2, K, K.enter * 1.2);
            return (
              <div key={i} style={{opacity: Math.min(1, q * 3), transformOrigin: 'left center', transform: 'scaleX(' + (1.16 - 0.16 * q) + ')'}}>
                <Marked text={line} mark={i === marked ? mark : undefined} drawn={enterAt(t, labelAt + K.enter, K, K.enter * 1.2)} />
              </div>
            );
          })}
        </div>
      </div>
    </AbsoluteFill>
  );
};

const BigNumber: React.FC<P> = (p) => (p.layout === 'roll' ? <Roll {...p} /> : <Fill {...p} />);

export default defineScene({component: BigNumber, schema, ownsExit: true});
