// One offer, with footage. tag: a light paper tag is lowered from the top edge on a string and swings to rest; each line darkens as it is said.
// burst: a paper page; a many-pointed seal with a gift spins in and each line bursts out of it; the footage fills the frame below.
import React from 'react';
import {AbsoluteFill} from 'remotion';
import {auditRole, enterAt, exitAt, itemTime, itemsAtShape, useKit, useSeconds} from '../../kit';
import {choice, media, numDefault, optText, z, type MotionProps} from '../../motion/schema';
import {useStyle} from '../../styles';
import {defineScene} from '../define';
import {Backdrop, LH, Marked, MediaCredit, displayType, firstMarked, useFitLines, useSpringAt} from '../shared';

const schema = z.object({
  layout: choice('Bố cục', ['tag', 'burst'], 'tag', {tag: 'Thẻ treo trên hình', burst: 'Dấu quà tặng trên nền giấy'}),
  label: optText('Dòng dẫn (ví dụ: Ưu đãi tháng này)'),
  lines: z.array(z.string()).min(1).max(3).meta({title: 'Nội dung ưu đãi (mỗi dòng một cụm nghĩa)', ui: 'lines'}), // lines() with a cap: an offer is one short sentence
  mark: optText('Cụm từ nhấn (có trong một dòng)'),
  src: media('Hình quay'),
  from: numDefault('Bắt đầu từ giây', 0, {min: 0, step: 0.1}),
  focusX: numDefault('Tâm hình ngang', 0.5, {min: 0, max: 1, step: 0.05}),
  focusY: numDefault('Tâm hình dọc', 0.5, {min: 0, max: 1, step: 0.05}),
  ...itemsAtShape,
});
type P = MotionProps<typeof schema>;

/** Size of the lead-in above the offer ("Ưu đãi tháng này"). */
const useLabelSize = () => {
  const {short, floor} = useKit();
  return Math.max(floor, short * 0.05);
};
/** The lead-in: an accent chip. */
const Chip: React.FC<{text: string; style?: React.CSSProperties}> = ({text, style}) => {
  const s = useStyle();
  return (
    <div style={{width: 'fit-content', padding: '0.14em 0.5em', borderRadius: s.shape.radius * 0.4, background: s.color.accent, color: s.color.accentInk,
      fontFamily: s.font.display, fontWeight: s.font.displayWeight, fontSize: useLabelSize(), lineHeight: LH, letterSpacing: '-0.01em', whiteSpace: 'nowrap', ...style}}>
      {s.font.upper ? text.toLocaleUpperCase('vi') : text}
    </div>
  );
};
/** The author's lines as shown, and the rows they are fitted as: landscape sets them on one row, so the text uses the width. */
const useRows = (raw: string[], wide: boolean) => {
  const s = useStyle();
  const lines = s.font.upper ? raw.map((l) => l.toLocaleUpperCase('vi')) : raw;
  return {lines, rows: wide ? [lines.join(' ')] : lines};
};

const Tag: React.FC<P> = ({label, lines: raw, mark, itemTimes, layerSeconds, area, src, from, focusX, focusY}) => {
  const s = useStyle();
  const K = s.motion;
  const {content, short} = useKit();
  const t = useSeconds();
  const wide = area.width > area.height;
  const {lines, rows} = useRows(raw, wide);
  const padX = short * 0.05, cut = short * 0.04; // side padding and the cut top corners
  const hole = short * 0.016, head = short * 0.085; // radius of the punched hole and the strip of the tag it sits in
  const tagW = wide ? content.w * 0.78 : content.w;
  const {size, oneRow} = useFitLines(rows, tagW - 2 * padX, content.h * (wide ? 0.22 : 0.26), short * 0.1);
  const marked = firstMarked(lines, mark);
  const at = (i: number) => itemTime(itemTimes, i, 0.75 + i * 0.35);
  const out = exitAt(t, layerSeconds, K, K.enter * 0.8);
  const k = Math.min(1, t / Math.max(0.1, layerSeconds));
  const tagTop = content.y + (wide ? short * 0.04 : 0);
  // lowered from above the frame while it swings on its string like a pendulum, then lifted away again
  const lowered = enterAt(t, 0.05, K, 0.6) * out;
  const swing = 10 * Math.exp(-2.4 * Math.max(0, t - 0.05)) * Math.cos(2 * Math.PI * 0.85 * Math.max(0, t - 0.05));
  const thread = s.shape.stroke * 0.5;
  return (
    <AbsoluteFill style={{background: s.color.ground}}>
      {/* slow push in around the top edge, which moves heads down and away from the tag */}
      <Backdrop src={src} from={from} focus={[focusX, focusY]} origin={[focusX, 0]} scale={1.06 + 0.05 * k} />
      <MediaCredit src={src} at="bottom" />
      <div style={{position: 'absolute', left: content.x, top: 0, width: wide ? 'fit-content' : tagW, maxWidth: tagW, paddingTop: tagTop, transformOrigin: '50% 0',
        transform: `translateY(${(lowered - 1) * (tagTop + content.h * 0.6)}px) rotate(${swing}deg)`}}>
        <div {...auditRole('decorative')} style={{position: 'absolute', left: '50%', top: -short * 0.3, height: short * 0.3 + tagTop + head / 2 - hole * 0.9, width: thread, marginLeft: -thread / 2,
          background: s.color.inkOnMedia, boxShadow: `0 0 ${short * 0.006}px ${s.color.scrim}`}} />
        {/* the hole shows the footage through the tag */}
        <div style={{padding: `${head}px ${padX}px ${size * 0.42}px`, background: s.color.surface, color: s.color.ink, display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center',
          borderRadius: `0 0 ${s.shape.radius * 0.5}px ${s.shape.radius * 0.5}px`,
          clipPath: `polygon(${cut}px 0, calc(100% - ${cut}px) 0, 100% ${cut}px, 100% 100%, 0 100%, 0 ${cut}px)`,
          WebkitMaskImage: `radial-gradient(circle at 50% ${head / 2}px, transparent ${hole}px, black ${hole + 1.5}px)`,
          maskImage: `radial-gradient(circle at 50% ${head / 2}px, transparent ${hole}px, black ${hole + 1.5}px)`, ...displayType(s, size)}}>
          {label?.trim() ? <Chip text={label.trim()} style={{marginBottom: size * 0.24}} /> : null}
          <div style={{whiteSpace: oneRow ? 'nowrap' : undefined}}>
            {lines.map((line, i) => (
              // a line is printed pale and darkens when it is said
              <React.Fragment key={i}>{wide && i > 0 ? ' ' : null}
                <span style={{display: wide ? 'inline' : 'block', opacity: 0.38 + 0.62 * enterAt(t, at(i), K, K.enter * 0.7)}}>
                  <Marked text={line} mark={i === marked ? mark : undefined} drawn={enterAt(t, at(i) + K.enter * 0.6, K, K.enter * 1.2)} />
                </span>
              </React.Fragment>
            ))}
          </div>
        </div>
      </div>
    </AbsoluteFill>
  );
};

const SEAL = 2.4; // burst: seal diameter, in label sizes
/** A many-pointed seal as a clip path. */
const STAR = `polygon(${Array.from({length: 32}, (_, i) => {
  const r = i % 2 ? 43 : 50, a = (Math.PI * i) / 16;
  return `${(50 + r * Math.sin(a)).toFixed(2)}% ${(50 - r * Math.cos(a)).toFixed(2)}%`;
}).join(', ')})`;

const Burst: React.FC<P> = ({label, lines: raw, mark, itemTimes, layerSeconds, area, src, from, focusX, focusY}) => {
  const s = useStyle();
  const K = s.motion;
  const {content, short} = useKit();
  const t = useSeconds();
  const pop = useSpringAt();
  const wide = area.width > area.height;
  const {lines, rows} = useRows(raw, wide);
  const pad = short * 0.05;
  const boxH = content.h * (wide ? 0.3 : 0.26);
  // landscape: one row while the offer fits on it at a good size, else the author's lines as in vertical
  const row = useFitLines(rows, content.w, boxH, short * 0.104);
  const stack = useFitLines(lines, content.w, boxH, short * 0.104);
  const inline = wide && row.oneRow;
  const {size, oneRow} = inline ? row : stack;
  const marked = firstMarked(lines, mark);
  const labelSize = useLabelSize();
  const seal = labelSize * SEAL, gap = size * 0.16;
  const textH = oneRow ? (inline ? 1 : lines.length) * size * LH : boxH;
  const at = (i: number) => itemTime(itemTimes, i, 0.6 + i * 0.35);
  const out = exitAt(t, layerSeconds, K);
  const k = Math.min(1, t / Math.max(0.1, layerSeconds));
  const top = content.y + seal + gap + textH + pad;
  const radius = s.shape.radius * 1.6;
  return (
    <AbsoluteFill style={{background: s.color.ground}}>
      {/* the footage runs to the frame's sides and bottom, caption band included: captions are white and only footage may lie under them.
          It is already cropped by the page, so it barely moves */}
      <Backdrop src={src} from={from} focus={[focusX, focusY]} scale={1 + 0.04 * k} style={{top, height: area.height - top, borderRadius: `${radius}px ${radius}px 0 0`}} />
      <MediaCredit src={src} at="top" style={{top: top + pad * 0.3, width: content.w - pad * 0.3}} />
      <div style={{position: 'absolute', left: content.x, top: content.y, width: content.w, color: s.color.ink, opacity: out, ...displayType(s, size)}}>
        <div style={{display: 'flex', alignItems: 'center', gap: labelSize * 0.4, marginBottom: gap}}>
          {/* the seal spins in and keeps turning slowly; the gift in it stays upright */}
          <div {...auditRole('decorative')} style={{position: 'relative', flex: 'none', width: seal, height: seal, display: 'flex', alignItems: 'center', justifyContent: 'center', color: s.color.accentInk}}>
            <div style={{position: 'absolute', inset: 0, background: s.color.accent, clipPath: STAR,
              transform: `rotate(${-200 * (1 - enterAt(t, 0.05, K, 0.8)) + 14 * t}deg) scale(${pop(0.05)})`}} />
            <svg viewBox="0 0 24 24" width="52%" height="52%" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round"
              style={{position: 'relative', transform: `scale(${pop(0.25)})`}}>
              <rect x={4.5} y={11} width={15} height={9.5} />
              <rect x={3} y={7.2} width={18} height={3.8} />
              <path d="M12 7.2v13.3M12 7.2c-1.2-3.6-5.6-4-5.6-1.6 0 1.5 2.6 1.6 5.6 1.6zM12 7.2c1.2-3.6 5.6-4 5.6-1.6 0 1.5-2.6 1.6-5.6 1.6z" />
            </svg>
          </div>
          {label?.trim() ? <Chip text={label.trim()} style={{transform: `scale(${pop(0.3)})`, transformOrigin: 'left center'}} /> : null}
        </div>
        <div style={{whiteSpace: oneRow ? 'nowrap' : undefined}}>
          {lines.map((line, i) => {
            // each line bursts out of the seal: it grows from the seal's centre and overshoots a little
            const p = pop(at(i));
            const up = gap + seal / 2 + (inline ? 0 : i * size * LH);
            return (
              <div key={i} style={{display: inline ? 'inline' : 'block'}}>{inline && i > 0 ? ' ' : null}
                <span style={{display: 'inline-block', maxWidth: '100%', opacity: Math.min(1, p * 3), transformOrigin: `${inline ? 0 : seal / 2}px ${-up}px`, transform: `scale(${p})`}}>
                  <Marked text={line} mark={i === marked ? mark : undefined} drawn={enterAt(t, at(i) + K.enter, K, K.enter * 1.2)} />
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </AbsoluteFill>
  );
};

const OfferLine: React.FC<P> = (p) => (p.layout === 'tag' ? <Tag {...p} /> : <Burst {...p} />);

export default defineScene({component: OfferLine, schema, ownsExit: true});
