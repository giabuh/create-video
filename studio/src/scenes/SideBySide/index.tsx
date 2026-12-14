// Two states side by side, each with its own footage. seam: the second picture slides in and pushes the first along (which keeps its crop),
// an accent seam on its leading edge, and the two texts open out of the seam like tabs, one each way. paper: a paper page; the pictures roll down like blinds and each text is assembled
// above its own picture from slats sliding in from both sides; the first is struck through when the second is said.
import React from 'react';
import {AbsoluteFill} from 'remotion';
import {auditRole, enterAt, exitAt, itemTime, itemsAtShape, useKit, useSeconds} from '../../kit';
import {choice, media, numDefault, optText, z, type MotionProps} from '../../motion/schema';
import {useStyle} from '../../styles';
import {defineScene} from '../define';
import {Backdrop, LH, Marked, MediaCredit, displayType, emphasisType, firstMarked, splitMark, useFitItems} from '../shared';

const side = (title: string) => z.string().min(1).max(48).meta({title}); // one short phrase per side: longer cannot be read beside a picture
const schema = z.object({
  layout: choice('Bố cục', ['seam', 'paper'], 'seam', {seam: 'Hai hình ghép mép', paper: 'Hai hình trên nền giấy'}),
  before: side('Vế trước (cái cũ, cái sai)'),
  after: side('Vế sau (cái mới, cái đúng)'),
  mark: optText('Cụm từ nhấn (có trong một vế)'),
  src: media('Hình vế trước'),
  src2: media('Hình vế sau'),
  from: numDefault('Hình vế trước: bắt đầu từ giây', 0, {min: 0, step: 0.1}),
  from2: numDefault('Hình vế sau: bắt đầu từ giây', 0, {min: 0, step: 0.1}),
  focusX: numDefault('Hình vế trước: tâm ngang', 0.5, {min: 0, max: 1, step: 0.05}),
  focusY: numDefault('Hình vế trước: tâm dọc', 0.5, {min: 0, max: 1, step: 0.05}),
  focus2X: numDefault('Hình vế sau: tâm ngang', 0.5, {min: 0, max: 1, step: 0.05}),
  focus2Y: numDefault('Hình vế sau: tâm dọc', 0.5, {min: 0, max: 1, step: 0.05}),
  ...itemsAtShape, // itemTimes[0]: the first side, itemTimes[1]: the second side
});
type P = MotionProps<typeof schema>;

/** When each side is said without voice timing: the first at once, the second a little before the middle. */
const useTimes = (itemTimes: number[] | undefined, layerSeconds: number) =>
  [itemTime(itemTimes, 0, 0.35), itemTime(itemTimes, 1, Math.min(2.4, Math.max(1.1, layerSeconds * 0.42)))];

const PAD = 0.36; // seam: tab side padding, in em

const Seam: React.FC<P> = ({before, after, mark, itemTimes, layerSeconds, area, src, src2, from, from2, focusX, focusY, focus2X, focus2Y}) => {
  const s = useStyle();
  const K = s.motion;
  const {content, short} = useKit();
  const t = useSeconds();
  const wide = area.width > area.height;
  const base = short * 0.085;
  const half = area.width / 2 - content.x;
  const {size, shown, oneRow} = useFitItems([before, after], wide ? half : content.w, 2 * base * LH, base, 2 * PAD, 0.85);
  const marked = firstMarked(shown, mark);
  const [atA, atB] = useTimes(itemTimes, layerSeconds);
  const out = exitAt(t, layerSeconds, K, K.enter * 0.6);
  const k = Math.min(1, t / Math.max(0.1, layerSeconds));
  // vertical: the seam lies across the frame, the first picture above it; landscape: down the middle
  const seam = wide ? area.width / 2 : content.y + content.h * 0.5;
  const line = s.shape.stroke;
  // the second picture pushes in at once, the seam on its leading edge; the tabs wait until the seam is nearly in place
  const pushAt = 0.1, pushFor = K.enter * 1.4, ready = pushAt + pushFor * 0.6;
  const pushed = enterAt(t, pushAt, K, pushFor);
  const rest = (wide ? area.width : area.height) - seam;
  const shift = (1 - pushed) * rest;
  const at = [Math.max(atA, ready), Math.max(atB, ready + K.stagger)];
  const open = at.map((x) => enterAt(t, x, K, K.enter * 1.1) * out);
  const tab = (i: number) => {
    const first = i === 0;
    // each tab slides out of the seam, away from it; the mask ends at the seam
    const away = (first ? 1 : -1) * (1 - open[i]) * 100;
    const parts = i === marked ? splitMark(shown[i], mark) : null;
    return (
      <div style={{overflow: 'hidden', display: 'flex', justifyContent: wide && first ? 'flex-end' : 'flex-start', ...(wide ? {width: half} : {})}}>
        <div style={{maxWidth: wide ? half : content.w, boxSizing: 'border-box', padding: '0.2em ' + PAD + 'em', whiteSpace: oneRow ? 'nowrap' : undefined,
          background: first ? s.color.surface : s.color.accent, color: first ? s.color.ink : s.color.accentInk,
          transform: wide ? 'translateX(' + away + '%)' : 'translateY(' + away + '%)'}}>
          {first ? <Marked text={shown[i]} mark={i === marked ? mark : undefined} drawn={enterAt(t, at[0] + K.enter, K, K.enter * 1.2)} />
            // on the accent fill the phrase is set in the emphasis face alone: an accent stroke would not show
            : parts ? <>{parts[0]}<span style={emphasisType(s)}>{parts[1]}</span>{parts[2]}</> : shown[i]}
        </div>
      </div>
    );
  };
  return (
    <AbsoluteFill style={{background: s.color.ground}}>
      {/* the first picture keeps its crop (only the slow move): the second slides in over it and pushes it along by half as much,
          so its middle ends up in the middle of its own half and no ground ever shows */}
      <Backdrop src={src} from={from} focus={[focusX, focusY]} scale={1.04 + 0.04 * k}
        style={{transform: (wide ? 'translateX(' : 'translateY(') + -pushed * rest / 2 + 'px)'}} />
      <Backdrop src={src2} from={from2} focus={[focus2X, focus2Y]} scale={1.08 - 0.04 * k}
        style={wide ? {left: seam, width: rest, transform: 'translateX(' + shift + 'px)'} : {top: seam, height: rest, transform: 'translateY(' + shift + 'px)'}} />
      <MediaCredit src={src} at={wide ? 'bottom' : 'top'} style={wide ? {width: half - short * 0.02} : undefined} />
      <MediaCredit src={src2} at="bottom" />
      {/* landscape: the seam stops above the caption band, where only footage may lie under the white captions */}
      <div {...auditRole('decorative')} style={{position: 'absolute', background: s.color.accent, opacity: out, ...(wide
        ? {left: seam - line / 2, top: 0, width: line, height: content.y + content.h, transform: 'translateX(' + shift + 'px)'}
        : {top: seam - line / 2, left: 0, height: line, width: area.width, transform: 'translateY(' + shift + 'px)'})}} />
      {/* vertical: the tabs meet at the seam, the first above it (over desks and backs), the second below (the top of its own picture);
          landscape: both at the top, back to back at the seam */}
      <div style={{position: 'absolute', color: s.color.ink, ...displayType(s, size), ...(wide
        ? {left: content.x, top: content.y, width: area.width - 2 * content.x, display: 'flex', alignItems: 'flex-start'}
        : {left: content.x, top: 0, width: content.w, height: seam, display: 'flex', flexDirection: 'column', justifyContent: 'flex-end'})}}>
        {tab(0)}
        {wide ? tab(1) : null}
      </div>
      {wide ? null : <div style={{position: 'absolute', left: content.x, top: seam, width: content.w, ...displayType(s, size)}}>{tab(1)}</div>}
    </AbsoluteFill>
  );
};

const SLATS = 4; // paper: horizontal slices a text is assembled from
const SLAT_GAP = 0.02, SLAT_FOR = 0.18; // seconds, the same in every style: the text is read while it is said, so it must line up within about 0.2 s

const Paper: React.FC<P> = ({before, after, mark, itemTimes, layerSeconds, area, src, src2, from, from2, focusX, focusY, focus2X, focus2Y}) => {
  const s = useStyle();
  const K = s.motion;
  const {content, short} = useKit();
  const t = useSeconds();
  const wide = area.width > area.height;
  const gap = short * 0.022, gutter = short * 0.03;
  const base = short * 0.085, max = wide ? short * 0.09 : base;
  const colW = wide ? content.w / 2 - gutter : content.w;
  const {size, shown, oneRow} = useFitItems([before, after], colW, 2 * base * LH, max, 0, 0.85);
  const marked = firstMarked(shown, mark);
  const times = useTimes(itemTimes, layerSeconds);
  const out = exitAt(t, layerSeconds, K);
  const k = Math.min(1, t / Math.max(0.1, layerSeconds));
  const radius = s.shape.radius * 1.4;
  const textH = (oneRow ? 1 : 2) * size * LH;
  const struck = enterAt(t, times[1] - 0.1, K, K.enter * 1.1);
  const text = (i: number) => {
    const settled = times[i] + (SLATS - 1) * SLAT_GAP + SLAT_FOR;
    const body = <Marked text={shown[i]} mark={i === marked ? mark : undefined} drawn={enterAt(t, settled, K, K.enter * 1.2)} />;
    // the first side is struck through when the second is said: the stroke is a background, so it follows a wrapped text
    const line = i === 0 ? <span style={{backgroundImage: 'linear-gradient(' + s.color.accent + ', ' + s.color.accent + ')', backgroundRepeat: 'no-repeat', backgroundPosition: '0 56%',
      backgroundSize: struck * 100 + '% 0.11em', boxDecorationBreak: 'clone', WebkitBoxDecorationBreak: 'clone'}}>{body}</span> : body;
    const moving = t >= times[i] && t < settled;
    return (
      <div style={{position: 'relative', flex: 'none', height: wide ? textH : undefined /* landscape: both pictures start at the same height */, whiteSpace: oneRow ? 'nowrap' : undefined, opacity: out}}>
        <div style={{opacity: t >= settled ? 1 : 0}}>{line}</div>
        {/* until it has settled the text is shown as slats that slide in from alternate sides and line up; the end slats keep room for diacritics */}
        {moving ? Array.from({length: SLATS}, (_, n) => {
          const q = enterAt(t, times[i] + n * SLAT_GAP, K, SLAT_FOR);
          return (
            <div key={n} {...auditRole('decorative')} aria-hidden style={{position: 'absolute', left: 0, top: 0, width: '100%', opacity: Math.min(1, q * 2.5),
              clipPath: 'inset(' + (n ? (n / SLATS) * 100 + '%' : '-0.4em') + ' -0.4em ' + (n < SLATS - 1 ? (1 - (n + 1) / SLATS) * 100 + '%' : '-0.4em') + ' -0.4em)',
              transform: 'translateX(' + (n % 2 ? 1 : -1) * (1 - q) * 0.3 + 'em)'}}>{line}</div>
          );
        }) : null}
      </div>
    );
  };
  const picture = (i: number, style: React.CSSProperties) => {
    const down = enterAt(t, 0.05 + i * 0.2, K, K.enter * 1.5);
    return (
      // the picture rolls down from its top edge like a blind
      <div style={{position: 'relative', overflow: 'hidden', borderRadius: radius, clipPath: 'inset(0 0 ' + (1 - down) * 100 + '% 0)', ...style}}>
        <Backdrop src={i ? src2 : src} from={i ? from2 : from} focus={i ? [focus2X, focus2Y] : [focusX, focusY]} scale={1.08 - 0.05 * k} />
        <MediaCredit src={i ? src2 : src} at="top" style={{left: 0, top: gap * 0.5, width: '100%', height: undefined, paddingRight: gap * 0.5, boxSizing: 'border-box'}} />
      </div>
    );
  };
  // the last picture includes the caption band: captions are white and only footage may lie under them
  const frame: React.CSSProperties = {position: 'absolute', left: content.x, top: content.y, width: area.width - 2 * content.x, bottom: wide ? short * 0.025 : content.x,
    color: s.color.ink, ...displayType(s, size)};
  if (wide) return (
    <AbsoluteFill style={{background: s.color.ground}}>
      {/* landscape: each text above its own picture; the two pictures touch, so no paper lies under a caption in the middle of the band */}
      <div style={{...frame, display: 'flex', flexDirection: 'column', gap}}>
        <div style={{display: 'flex'}}>{[0, 1].map((i) => <div key={i} style={{flex: 1, minWidth: 0}}>{text(i)}</div>)}</div>
        <div style={{flex: 1, display: 'flex', overflow: 'hidden', borderRadius: radius}}>{[0, 1].map((i) => <React.Fragment key={i}>{picture(i, {flex: 1, borderRadius: 0})}</React.Fragment>)}</div>
      </div>
    </AbsoluteFill>
  );
  return (
    <AbsoluteFill style={{background: s.color.ground}}>
      {/* vertical: text, its picture, text, its picture; the texts keep to the content width, clear of the platform buttons */}
      <div style={{...frame, display: 'flex', flexDirection: 'column', gap}}>
        <div style={{width: content.w}}>{text(0)}</div>
        {picture(0, {flex: 'none', height: content.h * 0.36})}
        <div style={{width: content.w}}>{text(1)}</div>
        {picture(1, {flex: 1})}
      </div>
    </AbsoluteFill>
  );
};

const SideBySide: React.FC<P> = (p) => (p.layout === 'seam' ? <Seam {...p} /> : <Paper {...p} />);

export default defineScene({component: SideBySide, schema, ownsExit: true});
