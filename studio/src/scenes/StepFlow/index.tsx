// Steps in order, with footage. flip: one step at a time on a light flap low in the frame, flipped down like a departure board.
// path: a paper page; a route line is drawn through numbered stops as each step is said; the footage sits in a window below.
import React from 'react';
import {AbsoluteFill, spring, useVideoConfig} from 'remotion';
import {fitFontSize, useFontsLoaded} from '../../fit';
import {Content, auditRole, enterAt, exitAt, itemTime, itemsAtShape, useKit, useSeconds} from '../../kit';
import {choice, lines, media, numDefault, optText, z, type MotionProps} from '../../motion/schema';
import {useStyle} from '../../styles';
import {defineScene} from '../define';
import {Backdrop, LH, MediaCredit, displayType, emphasisType, splitMark, useFitLines} from '../shared';

const schema = z.object({
  layout: choice('Bố cục', ['flip', 'path'], 'flip', {flip: 'Lật từng bước', path: 'Lộ trình trên nền giấy'}),
  items: lines('Các bước (mỗi dòng một bước)'),
  mark: optText('Cụm từ nhấn (có trong một bước)'),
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

const NUM = 1.45, PAD = 0.36; // flap: numeral block width and text side padding, in em

const Flip: React.FC<P> = ({items, mark, itemTimes, layerSeconds, area, src, from, focusX, focusY}) => {
  const s = useStyle();
  const K = s.motion;
  const {content, short} = useKit();
  const t = useSeconds();
  const wide = area.width > area.height;
  const max = short * (wide ? 0.1 : 0.082);
  const boxW = wide ? content.w * 0.7 : content.w;
  const {size, shown, oneRow} = useFitItems(items, boxW, 2 * max * LH, max, NUM + 2 * PAD);
  const n = shown.length;
  // without voice timing every step is held for the same time
  const hold = Math.max(0.5, (layerSeconds - 0.3 - K.enter) / n);
  const at = (i: number) => itemTime(itemTimes, i, 0.3 + i * hold);
  const out = exitAt(t, layerSeconds, K, K.enter * 0.6);
  const k = Math.min(1, t / Math.max(0.1, layerSeconds));
  return (
    <AbsoluteFill style={{background: s.color.ground}}>
      {/* slow push in around the bottom edge, which lifts heads away from the flap */}
      <Backdrop src={src} from={from} focus={[focusX, focusY]} origin={[focusX, 1]} scale={1.08 + 0.06 * k} />
      <MediaCredit src={src} at="top" />
      {/* a low block: the strip between the heads and the caption band; landscape keeps it to the right, clear of a close foreground */}
      <Content style={{display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', alignItems: wide ? 'flex-end' : 'flex-start', ...displayType(s, size)}}>
        <div {...auditRole('decorative')} style={{display: 'flex', gap: size * 0.14, marginBottom: size * 0.2, opacity: out}}>
          {shown.map((_, i) => (
            <div key={i} style={{width: size * 0.62, height: s.shape.stroke, overflow: 'hidden', borderRadius: s.shape.stroke, boxShadow: `0 1px 5px ${s.color.scrim}`,
              transform: `scaleX(${enterAt(t, 0.1 + i * K.stagger, K)})`, transformOrigin: 'left'}}>
              <div style={{position: 'absolute', inset: 0, background: s.color.inkOnMedia, opacity: 0.6}} />
              <div style={{position: 'absolute', inset: 0, background: s.color.accentOnMedia, transform: `scaleX(${enterAt(t, at(i), K)})`, transformOrigin: 'left'}} />
            </div>
          ))}
        </div>
        <div style={{display: 'grid', justifyItems: wide ? 'end' : 'start', alignItems: 'end', perspective: short * 1.3}}>
          {shown.map((text, i) => {
            // the flap before it falls forward first, then this one drops down from its top edge
            const down = enterAt(t, at(i) + (i ? K.enter * 0.3 : 0), K, K.enter * 1.1);
            const gone = i < n - 1 ? enterAt(t, at(i + 1), K, K.enter * 0.6) : 1 - out;
            return (
              <div key={i} style={{gridArea: '1 / 1', position: 'relative', display: 'flex', maxWidth: boxW, overflow: 'hidden', borderRadius: s.shape.radius * 0.3,
                background: s.color.surface, color: s.color.ink, whiteSpace: oneRow ? 'nowrap' : undefined, opacity: down <= 0 || gone >= 1 ? 0 : 1,
                transformOrigin: gone > 0 ? 'bottom' : 'top', transform: `rotateX(${gone > 0 ? -88 * gone : 88 * (1 - down)}deg)`}}>
                <div style={{flex: 'none', width: `${NUM}em`, display: 'flex', alignItems: 'center', justifyContent: 'center', background: s.color.accent, color: s.color.accentInk}}>{i + 1}</div>
                <div style={{padding: `0.2em ${PAD}em`}}><Marked text={text} mark={mark} drawn={enterAt(t, at(i) + K.enter * 1.2, K, K.enter * 1.2)} /></div>
              </div>
            );
          })}
        </div>
      </Content>
    </AbsoluteFill>
  );
};

const STOP = LH, GAP = 0.4, ROW = 0.42; // path: stop diameter (one text row), stop-to-text gap and gap between rows, in em

const Path: React.FC<P> = ({items, mark, itemTimes, layerSeconds, area, src, from, focusX, focusY}) => {
  const s = useStyle();
  const K = s.motion;
  const {content, short} = useKit();
  const t = useSeconds();
  const pop = useSpringAt();
  const wide = area.width > area.height;
  const pad = short * 0.05, gutter = short * 0.04, line = s.shape.stroke;
  const n = items.length;
  const base = short * 0.08, max = wide && n < 3 ? short * 0.1 : base; // two wide columns carry larger type on one row
  // vertical: the steps are rows on a rail down the left; landscape: columns on a rail across the width, each step on up to two rows
  const colW = wide ? (content.w - (n - 1) * gutter) / n : content.w;
  const boxH = content.h * 0.42;
  const rows = useFitLines(items, colW, boxH - (n - 1) * ROW * max, max, {padX: (STOP + GAP) / 2});
  const cols = useFitItems(items, colW, 2 * base * LH, max, 0, 0.85);
  const {size, shown, oneRow} = wide ? cols : rows;
  const textH = wide ? (STOP + 0.3) * size + (oneRow ? size * LH : 2 * base * LH) : oneRow ? (n * LH + (n - 1) * ROW) * size : boxH;
  const step = Math.min(1.4, Math.max(0.4, (layerSeconds - 1.2) / n));
  const at = (i: number) => itemTime(itemTimes, i, 0.4 + i * step);
  const out = exitAt(t, layerSeconds, K);
  const k = Math.min(1, t / Math.max(0.1, layerSeconds));
  const top = content.y + textH + pad, bottom = wide ? short * 0.025 : content.x;
  return (
    <AbsoluteFill style={{background: s.color.ground}}>
      {/* the window includes the caption band: captions are white and only footage may lie under them */}
      {/* the window already crops the footage, so it barely moves: a stronger push would cut the people at the window's sides */}
      <Backdrop src={src} from={from} focus={[focusX, focusY]} scale={1 + 0.04 * k}
        style={{top, left: content.x, width: area.width - 2 * content.x, height: area.height - top - bottom, borderRadius: s.shape.radius * 1.6}} />
      <MediaCredit src={src} at="top" style={{top: top + pad * 0.3, width: content.w - pad * 0.3}} />
      <div style={{position: 'absolute', left: content.x, top: content.y, width: content.w, display: wide ? 'flex' : 'block', gap: gutter, color: s.color.ink, opacity: out, ...displayType(s, size)}}>
        {shown.map((text, i) => {
          // the line reaches the next stop just as that step is said
          const reach = i < n - 1 ? Math.min(K.enter * 1.6, Math.max(0.1, at(i + 1) - at(i))) : 0;
          const drawn = i < n - 1 ? enterAt(t, at(i + 1) - reach, K, reach) : 0;
          const p = enterAt(t, at(i) + 0.1, K, K.enter * 1.1);
          return (
            <div key={i} style={{position: 'relative', width: colW, display: wide ? 'block' : 'flex', gap: `${GAP}em`, paddingBottom: !wide && i < n - 1 ? `${ROW}em` : 0}}>
              {i < n - 1 ? (
                <div {...auditRole('decorative')} style={{position: 'absolute', background: s.color.accent, ...(wide
                  ? {left: `${STOP / 2}em`, top: `calc(${STOP / 2}em - ${line / 2}px)`, width: colW + gutter, height: line, transform: `scaleX(${drawn})`, transformOrigin: 'left'}
                  : {left: `calc(${STOP / 2}em - ${line / 2}px)`, top: `${STOP / 2}em`, width: line, height: '100%', transform: `scaleY(${drawn})`, transformOrigin: 'top'})}} />
              ) : null}
              <div style={{position: 'relative', flex: 'none', width: `${STOP}em`, height: `${STOP}em`, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center',
                background: s.color.accent, color: s.color.accentInk, transform: `scale(${pop(at(i))})`}}>
                <span style={{fontSize: '0.62em', lineHeight: 1}}>{i + 1}</span>
              </div>
              {/* the step is pulled out from behind its stop; the mask is padded so diacritics are not cut */}
              <div style={{flex: 1, minWidth: 0, overflow: 'hidden', padding: '0.14em 0.2em 0.1em 0', margin: `${wide ? 0.16 : -0.14}em -0.2em -0.1em 0`, whiteSpace: oneRow ? 'nowrap' : undefined}}>
                <div style={{transform: `translateX(${(p - 1) * 1.6}em)`, opacity: Math.min(1, p * 2.5)}}>
                  <Marked text={text} mark={mark} drawn={enterAt(t, at(i) + K.enter, K, K.enter * 1.2)} />
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </AbsoluteFill>
  );
};

const StepFlow: React.FC<P> = (p) => (p.layout === 'flip' ? <Flip {...p} /> : <Path {...p} />);

export default defineScene({component: StepFlow, schema, ownsExit: true});
