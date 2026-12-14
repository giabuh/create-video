// A term and what it means, with footage. tag: the term swings down on an accent tag hinged at its corner; two brackets under it part and the light panel
// with the meaning opens between them.
// ring: a paper page; a pen ring is drawn around the term and an accent bar wipes across each line of the meaning, leaving the words; the footage fills the frame below.
import React from 'react';
import {AbsoluteFill} from 'remotion';
import {widthOf} from '../../fit';
import {auditRole, enterAt, exitAt, itemTime, itemsAtShape, useKit, useSeconds} from '../../kit';
import {choice, media, numDefault, text, z, type MotionProps} from '../../motion/schema';
import {useStyle} from '../../styles';
import {defineScene} from '../define';
import {Backdrop, LH, MediaCredit, displayType, emphasisType, useFitLines, useSpringAt} from '../shared';

// no mark here: the term is the one emphasised phrase of the scene
const schema = z.object({
  layout: choice('Bố cục', ['tag', 'ring'], 'tag', {tag: 'Nhãn thuật ngữ trên hình', ring: 'Khoanh thuật ngữ trên nền giấy'}),
  term: text('Thuật ngữ'),
  lines: z.array(z.string()).min(1).max(3).meta({title: 'Lời giải thích (mỗi dòng một cụm nghĩa)', ui: 'lines'}), // lines() with a cap: a longer note cannot be read
  src: media('Hình quay'),
  from: numDefault('Bắt đầu từ giây', 0, {min: 0, step: 0.1}),
  focusX: numDefault('Tâm hình ngang', 0.5, {min: 0, max: 1, step: 0.05}),
  focusY: numDefault('Tâm hình dọc', 0.5, {min: 0, max: 1, step: 0.05}),
  ...itemsAtShape,
});
type P = MotionProps<typeof schema>;

/** When each line of the meaning starts without voice timing: after the term, evenly, all in by about two thirds of the scene. */
const useTimes = (n: number, itemTimes: number[] | undefined, layerSeconds: number) => {
  const step = Math.min(1.1, Math.max(0.4, (layerSeconds - 2) / n));
  return (i: number) => itemTime(itemTimes, i, 0.8 + i * step);
};

/** Width (px at size, display face) of the longer row when the words are split over two rows as evenly as they go. */
const twoRowWidth = (line: string, size: number, weight: number, family: string) => {
  const words = line.split(/\s+/).filter(Boolean);
  const w = (a: string[]) => widthOf(a.join(' '), size, weight, family);
  return Math.min(...words.slice(1).map((_, i) => Math.max(w(words.slice(0, i + 1)), w(words.slice(i + 1)))), w(words));
};

const TAG = 0.36, PANEL = 0.56; // tag: side padding of the term tag and of the panel (its brackets stand in that padding), in em

const Tag: React.FC<P> = ({term, lines: raw, itemTimes, layerSeconds, area, src, from, focusX, focusY}) => {
  const s = useStyle();
  const K = s.motion;
  const {content, short} = useKit();
  const t = useSeconds();
  const swing = useSpringAt();
  const wide = area.width > area.height;
  const head = useFitLines([term], content.w, 2 * short * 0.1 * LH, short * 0.1, {padX: TAG});
  // landscape: the meaning runs across the width on one or two rows instead of stacking its lines
  const body = useFitLines(wide ? [raw.join(' ')] : raw, content.w, wide ? 2 * short * 0.08 * LH : content.h * 0.3, short * 0.08, {padX: PANEL});
  const lines = body.shown;
  // a meaning on two rows gets a panel as wide as its longer row, not a slab across the frame
  const panelW = wide && !body.oneRow ? Math.min(content.w, twoRowWidth(body.shown[0], body.size, s.font.displayWeight, s.font.display) * 1.04 + 2 * PANEL * body.size) : content.w;
  const at = useTimes(raw.length, itemTimes, layerSeconds);
  const tagAt = Math.max(0, Math.min(0.15, at(0) - 0.5));
  const p = swing(tagAt);
  const out = exitAt(t, layerSeconds, K, K.enter * 0.6);
  const k = Math.min(1, t / Math.max(0.1, layerSeconds));
  const r = s.shape.radius * 0.5;
  // two brackets stand closed under the tag, then part: the panel opens between them with the first row of the meaning;
  // every later row is uncovered when it is said, and the brackets grow down with it (vertical)
  const TOP = 0.26, BOTTOM = 0.3;
  const part = enterAt(t, at(0) - K.enter * 0.4, K, K.enter * 1.4);
  const stand = swing(Math.max(0, at(0) - K.enter * 0.4 - 0.25));
  const row = (i: number) => enterAt(t, at(i) - K.enter * 0.5, K, K.enter * 0.7);
  const byRow = !wide && body.oneRow;
  // landscape, lines joined on one row: the brackets part as far as the end of each line when it is said
  const w = (n: number) => widthOf(raw.slice(0, n).join(' '), 100, s.font.displayWeight, s.font.display);
  const open = wide && body.oneRow ? raw.reduce((sum, _, i) => sum + ((w(i + 1) - w(i)) / w(raw.length)) * (i ? row(i) : part), 0) : part;
  const below = byRow ? lines.reduce((sum, _, i) => sum + (i ? (1 - row(i)) * LH : 0), 0) : 0; // rows still covered, in em
  const shut = 'calc(' + (1 - open) * 100 + '% - ' + (1 - open) * (2 * PANEL + 0.1) + 'em)'; // how far the right bracket still is from its place
  const bracket = (right: boolean): React.CSSProperties => ({position: 'absolute', top: '0.16em', bottom: 'calc(' + below + 'em + 0.16em)', width: '0.2em', [right ? 'right' : 'left']: right ? 'calc(' + shut + ' + 0.16em)' : '0.16em',
    border: s.shape.stroke * 0.75 + 'px solid ' + s.color.accent, [right ? 'borderLeft' : 'borderRight']: 'none', transform: 'scaleY(' + stand + ')'});
  return (
    <AbsoluteFill style={{background: s.color.ground}}>
      {/* slow push in around the top edge, which moves heads down, away from the note */}
      <Backdrop src={src} from={from} focus={[focusX, focusY]} origin={[focusX, 0]} scale={1.04 + 0.05 * k} />
      <MediaCredit src={src} at="bottom" />
      <div style={{position: 'absolute', left: content.x, top: content.y, width: content.w, opacity: out}}>
        <div style={{...displayType(s, head.size), display: 'inline-block', maxWidth: '100%', verticalAlign: 'top', padding: '0.1em ' + TAG + 'em', borderRadius: r + 'px ' + r + 'px ' + r + 'px 0',
          background: s.color.accent, color: s.color.accentInk, whiteSpace: head.oneRow ? 'nowrap' : undefined, opacity: Math.min(1, Math.max(0, (t - tagAt) / 0.1)),
          transformOrigin: '0 100%', transform: 'rotate(' + (1 - p) * -16 + 'deg)'}}>
          <span style={emphasisType(s)}>{head.shown[0]}</span>
        </div>
        <div style={{...displayType(s, body.size), position: 'relative', width: 'fit-content', maxWidth: panelW, color: s.color.ink, whiteSpace: body.oneRow ? 'nowrap' : undefined}}>
          <div style={{padding: TOP + 'em ' + PANEL + 'em ' + BOTTOM + 'em', borderRadius: '0 ' + r + 'px ' + r + 'px ' + r + 'px', background: s.color.surface,
            clipPath: stand > 0 ? 'inset(0 ' + shut + ' ' + below + 'em 0)' : 'inset(0 100% 0 0)'}}>
            {/* a line not said yet stays blank, so the padding beside the bracket never shows the start of the next one */}
            {wide && body.oneRow
              ? <div>{raw.map((line, i) => <span key={i} style={{opacity: i === 0 || row(i) > 0 ? 1 : 0}}>{(i ? ' ' : '') + (s.font.upper ? line.toLocaleUpperCase('vi') : line)}</span>)}</div>
              : lines.map((line, i) => <div key={i} style={{opacity: !byRow || i === 0 || row(i) > 0 ? 1 : 0}}>{line}</div>)}
          </div>
          <div {...auditRole('decorative')} style={bracket(false)} />
          <div {...auditRole('decorative')} style={bracket(true)} />
        </div>
      </div>
    </AbsoluteFill>
  );
};

const RING_X = 0.42, RING_Y = 0.12; // ring: how far the pen ring stands off the term, in em

/** A loose pen loop around a w x h box: up the left side, over the top, round the bottom and a little past its own start.
 *  Its corners are full, so the first and last letters of a term on two rows stay inside it. */
const loop = (w: number, h: number) => {
  const pt = (x: number, y: number) => (x * w).toFixed(1) + ' ' + (y * h).toFixed(1);
  const arc = (...p: [number, number][]) => 'C' + p.map(([x, y]) => pt(x, y)).join(' ');
  return 'M' + pt(0.02, 0.52) + arc([0, 0.04], [0.08, -0.02], [0.5, -0.01]) + arc([0.92, 0], [1, 0.04], [0.99, 0.5]) + arc([0.98, 0.96], [0.92, 1.02], [0.5, 1.01])
    + arc([0.08, 1], [0, 0.96], [0, 0.55]) + arc([-0.008, 0.45], [-0.008, 0.36], [0.004, 0.27]);
};

const Ring: React.FC<P> = ({term, lines: raw, itemTimes, layerSeconds, area, src, from, focusX, focusY}) => {
  const s = useStyle();
  const K = s.motion;
  const {content, short} = useKit();
  const t = useSeconds();
  const pop = useSpringAt();
  const wide = area.width > area.height;
  const pad = short * 0.05;
  const headMax = short * 0.1;
  // the ring stands off the term on both sides; landscape keeps the term to the left third and the meaning beside it
  const head = useFitLines([term], (wide ? content.w * 0.36 : content.w) - 2 * RING_X * headMax, 2 * headMax * LH, headMax);
  // the term's own width in the emphasis face (its longer row when it takes two), so the ring hugs it
  const termW = Math.min(wide ? content.w * 0.36 : content.w, (head.oneRow ? widthOf(head.shown[0], head.size * 1.06, s.font.emphasisWeight, s.font.emphasis)
    : twoRowWidth(head.shown[0], head.size * 1.06, s.font.emphasisWeight, s.font.emphasis)) * 1.04);
  const termH = (head.oneRow ? 1 : 2) * head.size * LH;
  const ringW = termW + 2 * RING_X * head.size, ringH = termH + 2 * RING_Y * (head.oneRow ? 1 : 2) * head.size; // two rows fill the corners, so the ring stands further off
  const gap = wide ? short * 0.06 : head.size * 0.32;
  // vertical: the meaning starts on the same left edge as the term inside its ring
  const indent = wide ? 0 : RING_X * head.size;
  const bodyW = wide ? content.w - ringW - gap : content.w - indent;
  const bodyMax = short * 0.08, bodyBox = wide ? 2 * bodyMax * LH : content.h * 0.24;
  // landscape: the meaning runs beside the term on one or two rows instead of stacking its lines
  const body = useFitLines(wide ? [raw.join(' ')] : raw, bodyW, bodyBox, bodyMax);
  const lines = body.shown;
  const bodyH = body.oneRow ? lines.length * body.size * LH : bodyBox;
  // a meaning on two rows is as wide as its longer row, so the bar wipes across the words and not across empty paper
  const rowW = wide && !body.oneRow ? Math.min(bodyW, twoRowWidth(lines[0], body.size, s.font.displayWeight, s.font.display) * 1.04) : bodyW;
  const textH = wide ? Math.max(ringH, bodyH) : ringH + gap + bodyH;
  const at = useTimes(raw.length, itemTimes, layerSeconds);
  const ringAt = Math.max(0, Math.min(0.2, at(0) - 0.55));
  const drawn = enterAt(t, ringAt + 0.1, K, K.enter * 1.3);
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
      <div style={{position: 'absolute', left: content.x, top: content.y, width: content.w, display: 'flex', flexDirection: wide ? 'row' : 'column', alignItems: wide ? 'center' : 'flex-start', gap,
        height: wide ? textH : undefined, color: s.color.ink, opacity: out}}>
        <div style={{position: 'relative', flex: 'none', width: ringW, height: ringH, display: 'flex', alignItems: 'center', justifyContent: 'center', ...displayType(s, head.size)}}>
          <span style={{...emphasisType(s), display: 'block', width: termW, whiteSpace: head.oneRow ? 'nowrap' : undefined, 
            transform: 'scale(' + (0.86 + 0.14 * pop(ringAt)) + ')', opacity: Math.min(1, Math.max(0, (t - ringAt) / 0.12))}}>{head.shown[0]}</span>
          <svg {...auditRole('decorative')} viewBox={'0 0 ' + ringW.toFixed(1) + ' ' + ringH.toFixed(1)} style={{position: 'absolute', inset: 0, width: '100%', height: '100%', overflow: 'visible'}}>
            <path d={loop(ringW, ringH)} fill="none" stroke={s.color.accent} strokeWidth={s.shape.stroke} strokeLinecap="round"
              pathLength={1} strokeDasharray={1} strokeDashoffset={1 - drawn} opacity={drawn > 0 ? 1 : 0} />
          </svg>
        </div>
        <div style={{flex: 'none', minWidth: 0, maxWidth: rowW, marginLeft: indent, whiteSpace: body.oneRow ? 'nowrap' : undefined, ...displayType(s, body.size)}}>
          {lines.map((line, i) => {
            // an accent bar grows across the line from the left, then leaves to the right with the words behind it
            const start = wide ? at(0) : at(i);
            const cover = enterAt(t, start, K, K.enter * 0.6), leave = enterAt(t, start + K.enter * 0.6, K, K.enter * 0.7);
            return (
              <div key={i} style={{position: 'relative', width: 'fit-content', maxWidth: '100%'}}>
                <div style={{opacity: cover >= 1 ? 1 : 0}}>{line}</div>
                <div {...auditRole('decorative')} style={{position: 'absolute', inset: '0.06em -0.1em', background: s.color.accent, borderRadius: s.shape.radius * 0.2,
                  transformOrigin: leave > 0 ? 'right' : 'left', transform: 'scaleX(' + (leave > 0 ? 1 - leave : cover) + ')'}} />
              </div>
            );
          })}
        </div>
      </div>
    </AbsoluteFill>
  );
};

const ConceptNote: React.FC<P> = (p) => (p.layout === 'tag' ? <Tag {...p} /> : <Ring {...p} />);

export default defineScene({component: ConceptNote, schema, ownsExit: true});
