// Steps in order, with footage. flip: one step at a time on a light flap low in the frame, flipped down like a departure board.
// path: a paper page; a route line is drawn through numbered stops as each step is said; the footage sits in a window below.
import React from 'react';
import {AbsoluteFill} from 'remotion';
import {Content, auditRole, enterAt, exitAt, itemTime, itemsAtShape, useKit, useSeconds} from '../../kit';
import {choice, media, numDefault, optText, z, type MotionProps} from '../../motion/schema';
import {useStyle} from '../../styles';
import {defineScene} from '../define';
import {Backdrop, LH, Marked, MediaCredit, displayType, firstMarked, useFitItems, useFitLines, useSpringAt} from '../shared';

const schema = z.object({
  layout: choice('Bố cục', ['flip', 'path'], 'flip', {flip: 'Lật từng bước', path: 'Lộ trình trên nền giấy'}),
  items: z.array(z.string()).min(1).max(5).meta({title: 'Các bước (mỗi dòng một bước)', ui: 'lines'}), // lines() with a cap: more than five cannot be read
  mark: optText('Cụm từ nhấn (có trong một bước)'),
  src: media('Hình quay'),
  from: numDefault('Bắt đầu từ giây', 0, {min: 0, step: 0.1}),
  focusX: numDefault('Tâm hình ngang', 0.5, {min: 0, max: 1, step: 0.05}),
  focusY: numDefault('Tâm hình dọc', 0.5, {min: 0, max: 1, step: 0.05}),
  ...itemsAtShape,
});
type P = MotionProps<typeof schema>;

const NUM = 1.45, PAD = 0.36; // flap: numeral block width and text side padding, in em

const Flip: React.FC<P> = ({items, mark, itemTimes, layerSeconds, area, src, from, focusX, focusY}) => {
  const s = useStyle();
  const K = s.motion;
  const {content, short} = useKit();
  const t = useSeconds();
  const wide = area.width > area.height;
  const max = short * 0.1;
  const boxW = wide ? content.w * 0.7 : content.w;
  // vertical: a step too long for one row at full size takes two rows instead of shrinking
  const {size, shown, oneRow} = useFitItems(items, boxW, 2 * max * LH, max, NUM + 2 * PAD, wide ? 0.7 : 1);
  const marked = firstMarked(shown, mark);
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
            <div key={i} style={{width: size * 0.62, height: s.shape.stroke, overflow: 'hidden', borderRadius: s.shape.stroke, boxShadow: `0 ${short * 0.001}px ${short * 0.005}px ${s.color.scrim}`,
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
                <div style={{padding: `0.2em ${PAD}em`}}><Marked text={text} mark={i === marked ? mark : undefined} drawn={enterAt(t, at(i) + K.enter * 1.2, K, K.enter * 1.2)} /></div>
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
  const marked = firstMarked(shown, mark);
  const stop = wide ? 0.8 : STOP; // landscape: smaller stops and a tight rail leave the footage about two thirds of the frame
  const textH = wide ? (stop + 0.14) * size + (oneRow ? size * LH : 2 * base * LH) : oneRow ? (n * LH + (n - 1) * ROW) * size : boxH;
  const step = Math.min(1.4, Math.max(0.4, (layerSeconds - 1.2) / n));
  const at = (i: number) => itemTime(itemTimes, i, 0.4 + i * step);
  const out = exitAt(t, layerSeconds, K);
  const k = Math.min(1, t / Math.max(0.1, layerSeconds));
  const top = content.y + textH + pad * (wide ? 0.7 : 1);
  const radius = s.shape.radius * 1.6;
  return (
    <AbsoluteFill style={{background: s.color.ground}}>
      {/* the footage includes the caption band: captions are white and only footage may lie under them.
          vertical: a window inside the page; landscape: it runs to the frame's edges and bottom */}
      {/* the window already crops the footage, so it barely moves: a stronger push would cut the people at the window's sides */}
      <Backdrop src={src} from={from} focus={[focusX, focusY]} scale={1 + 0.04 * k}
        style={wide ? {top, height: area.height - top, borderRadius: `${radius}px ${radius}px 0 0`}
          : {top, left: content.x, width: area.width - 2 * content.x, height: area.height - top - content.x, borderRadius: radius}} />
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
                  ? {left: `${stop / 2}em`, top: `calc(${stop / 2}em - ${line / 2}px)`, width: colW + gutter, height: line, transform: `scaleX(${drawn})`, transformOrigin: 'left'}
                  : {left: `calc(${STOP / 2}em - ${line / 2}px)`, top: `${STOP / 2}em`, width: line, height: '100%', transform: `scaleY(${drawn})`, transformOrigin: 'top'})}} />
              ) : null}
              <div style={{position: 'relative', flex: 'none', width: `${stop}em`, height: `${stop}em`, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center',
                background: s.color.accent, color: s.color.accentInk, transform: `scale(${pop(at(i))})`}}>
                <span style={{fontSize: `${stop * 0.52}em`, lineHeight: 1}}>{i + 1}</span>
              </div>
              {/* the step is pulled out from behind its stop; the mask is padded so diacritics are not cut */}
              <div style={{flex: 1, minWidth: 0, overflow: 'hidden', padding: '0.14em 0.2em 0.1em 0', margin: `${wide ? 0 : -0.14}em -0.2em -0.1em 0`, whiteSpace: oneRow ? 'nowrap' : undefined}}>
                <div style={{transform: `translateX(${(p - 1) * 1.6}em)`, opacity: Math.min(1, p * 2.5)}}>
                  <Marked text={text} mark={i === marked ? mark : undefined} drawn={enterAt(t, at(i) + K.enter, K, K.enter * 1.2)} />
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
