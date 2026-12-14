// A quote with its source, with footage. bubble: a quote mark pops at the top of the frame and a light card grows out of it in a circle.
// page: a paper page; the quote is set faint and inked word by word as it is read; the footage fills the frame below.
import React from 'react';
import {AbsoluteFill} from 'remotion';
import {fitFontSize, widthOf} from '../../fit';
import {auditRole, enterAt, exitAt, itemTime, itemsAtShape, useKit, useSeconds} from '../../kit';
import {choice, media, numDefault, optText, text, z, type MotionProps} from '../../motion/schema';
import {useStyle} from '../../styles';
import {defineScene} from '../define';
import {Backdrop, LH, Marked, MediaCredit, displayType, emphasisType, firstMarked, splitMark, useFitLines, useSpringAt} from '../shared';

const schema = z.object({
  layout: choice('Bố cục', ['bubble', 'page'], 'bubble', {bubble: 'Lời trích trên hình', page: 'Lời trích trên nền giấy'}),
  lines: z.array(z.string()).min(1).max(4).meta({title: 'Lời trích (mỗi dòng một cụm nghĩa)', ui: 'lines'}), // lines() with a cap: a longer quote cannot be read
  mark: optText('Cụm từ nhấn (có trong một dòng)'),
  source: text('Dòng nguồn (ví dụ: Nguồn: tên tài liệu)'),
  src: media('Hình quay'),
  from: numDefault('Bắt đầu từ giây', 0, {min: 0, step: 0.1}),
  focusX: numDefault('Tâm hình ngang', 0.5, {min: 0, max: 1, step: 0.05}),
  focusY: numDefault('Tâm hình dọc', 0.5, {min: 0, max: 1, step: 0.05}),
  ...itemsAtShape,
});
type P = MotionProps<typeof schema>;

const COMMA = 'M10.5 1.5C5 4 1.5 8.5 1.5 13a5 5 0 1 0 5-5c-.4 0-.8.05-1.2.14C6.2 6 8.2 4.2 11 3Z'; // one opening quote stroke in a 12 x 19 box

/** The opening quote mark on an accent disc, d em across. */
const QuoteMark: React.FC<{d: number; pop: number}> = ({d, pop}) => {
  const s = useStyle();
  return (
    <div {...auditRole('decorative')} style={{flex: 'none', width: d + 'em', height: d + 'em', borderRadius: '50%', background: s.color.accent, display: 'flex',
      alignItems: 'center', justifyContent: 'center', transform: 'scale(' + pop + ') rotate(' + (1 - pop) * -50 + 'deg)'}}>
      <svg viewBox="0 0 26 19" style={{width: '56%'}}>
        <path d={COMMA} fill={s.color.accentInk} />
        <path d={COMMA} fill={s.color.accentInk} transform="translate(13 0)" />
      </svg>
    </div>
  );
};

/** Width (px at size, display face) of the longer row when the words are split over two rows as evenly as they go. */
const twoRowWidth = (line: string, size: number, weight: number, family: string) => {
  const words = line.split(/\s+/).filter(Boolean);
  const w = (a: string[]) => widthOf(a.join(' '), size, weight, family);
  return Math.min(...words.slice(1).map((_, i) => Math.max(w(words.slice(0, i + 1)), w(words.slice(i + 1)))), w(words));
};

const SRC_GAP = 0.4, DASH = 0.9; // source line: room above it and dash length, in em of the quote

/** Size of the source line (body face, one row while it fits above the size floor; a longer one wraps to a second row) and the height it takes
 *  under a quote set at size px. */
const useSource = (source: string, width: number, size: number) => {
  const s = useStyle();
  const {short, floor} = useKit();
  const room = width - (DASH + 0.3) * size;
  const px = fitFontSize({text: source, maxSize: Math.round(short * 0.042), minSize: Math.ceil(floor), width: room, height: short,
    weight: s.font.bodyWeight, family: s.font.body, lineHeight: LH, wrap: false});
  return {px, h: SRC_GAP * size + px * LH * (widthOf(source, px, s.font.bodyWeight, s.font.body) > room ? 2 : 1)};
};

/** The source under the quote: a short accent dash is drawn, then the line comes out of it. side: beside the quote instead, behind an upright rule. */
const Source: React.FC<{source: string; px: number; at: number; side?: boolean}> = ({source, px, at, side}) => {
  const s = useStyle();
  const t = useSeconds();
  const K = s.motion;
  const p = enterAt(t, at + K.enter * 0.5, K, K.enter * 1.2);
  return (
    <div style={{display: 'flex', alignItems: side ? 'stretch' : 'center', gap: '0.3em', marginTop: side ? 0 : SRC_GAP + 'em'}}>
      <div {...auditRole('decorative')} style={{flex: 'none', background: s.color.accent, ...(side
        ? {width: s.shape.stroke * 0.75, transform: 'scaleY(' + enterAt(t, at, K) + ')', transformOrigin: 'top'}
        : {width: DASH + 'em', height: s.shape.stroke * 0.75, alignSelf: 'flex-start', marginTop: px * LH / 2 - s.shape.stroke * 0.375, transform: 'scaleX(' + enterAt(t, at, K) + ')', transformOrigin: 'left'})}} />
      <div style={{fontFamily: s.font.body, fontWeight: s.font.bodyWeight, fontSize: px, lineHeight: LH, letterSpacing: 0,
        clipPath: 'inset(-10% ' + (1 - p) * 100 + '% -10% 0)', transform: 'translateX(' + (p - 1) * 0.4 + 'em)'}}>{source}</div>
    </div>
  );
};

const PAD = 0.5, DISC = 1.1; // bubble: card side padding and quote disc, in em

const Bubble: React.FC<P> = ({lines: raw, mark, source, itemTimes, layerSeconds, area, src, from, focusX, focusY}) => {
  const s = useStyle();
  const K = s.motion;
  const {content, short} = useKit();
  const t = useSeconds();
  const pop = useSpringAt();
  const wide = area.width > area.height;
  // landscape: the quote runs across the width on one or two rows instead of stacking its lines
  const {size, shown, oneRow} = useFitLines(wide ? [raw.join(' ')] : raw, content.w, content.h * (wide ? 0.24 : 0.32), short * (wide ? 0.094 : 0.09), {padX: PAD});
  const marked = firstMarked(shown, mark);
  // a quote on two rows gets a card as wide as its longer row (8% spare for the emphasis face), not a slab across the frame
  const cardW = wide && !oneRow ? Math.min(content.w, twoRowWidth(shown[0], size, s.font.displayWeight, s.font.display) * 1.08 + 2 * PAD * size) : content.w;
  const {px} = useSource(source, cardW - 2 * PAD * size, size);
  const at = itemTime(itemTimes, 0, 0.3);
  const grow = enterAt(t, at, K, K.enter * 1.5);
  const out = exitAt(t, layerSeconds, K, K.enter * 0.6);
  const k = Math.min(1, t / Math.max(0.1, layerSeconds));
  const markAt = wide ? at + 0.5 : itemTime(itemTimes, Math.max(0, marked), at + 0.5);
  return (
    <AbsoluteFill style={{background: s.color.ground}}>
      {/* slow push in around the top edge, which moves heads down, away from the card */}
      <Backdrop src={src} from={from} focus={[focusX, focusY]} origin={[focusX, 0]} scale={1.04 + 0.05 * k} />
      <MediaCredit src={src} at="bottom" />
      <div style={{position: 'absolute', left: content.x, top: content.y, width: content.w, opacity: out, color: s.color.ink, ...displayType(s, size)}}>
        <div style={{position: 'relative', display: 'inline-block', maxWidth: cardW, marginTop: DISC / 2 + 'em'}}>
          {/* the card grows out of the quote mark: a circle centred on the disc */}
          <div style={{background: s.color.surface, borderRadius: s.shape.radius, padding: DISC / 2 + 0.16 + 'em ' + PAD + 'em 0.4em',
            clipPath: 'circle(' + grow * 145 + '% at ' + (PAD + DISC / 2) + 'em 0)', whiteSpace: oneRow ? 'nowrap' : undefined}}>
            {shown.map((line, i) => (
              <div key={i}><Marked text={line} mark={i === marked ? mark : undefined} drawn={enterAt(t, markAt + K.enter * 0.6, K, K.enter * 1.2)} /></div>
            ))}
            <Source source={source} px={px} at={at + K.enter * 1.2} />
          </div>
          <div style={{position: 'absolute', left: PAD + 'em', top: -DISC / 2 + 'em'}}><QuoteMark d={DISC} pop={pop(Math.max(0, at - 0.2))} /></div>
        </div>
      </div>
    </AbsoluteFill>
  );
};

type Tok = {text: string; hit: boolean; at: number};
const READ = 0.13; // page: most seconds a word takes when the quote is inked without voice timing

const Page: React.FC<P> = ({lines: raw, mark, source, itemTimes, layerSeconds, area, src, from, focusX, focusY}) => {
  const s = useStyle();
  const K = s.motion;
  const {content, short, floor} = useKit();
  const t = useSeconds();
  const pop = useSpringAt();
  const wide = area.width > area.height;
  const pad = short * 0.05;
  const disc = wide ? 1 : 0.8;
  const max = short * (wide ? 0.094 : 0.086);
  // vertical: the mark sits above the quote; landscape: beside it, and the quote runs across the width on one or two rows
  const textW = wide ? content.w - (disc + 0.4) * max : content.w;
  const boxH = wide ? 2 * max * LH : content.h * 0.33;
  const {size, shown, oneRow} = useFitLines(wide ? [raw.join(' ')] : raw, textW, boxH, max);
  const lines = wide ? raw.map((l) => (s.font.upper ? l.toLocaleUpperCase('vi') : l)) : shown; // the author's lines keep their own start times on the joined row
  const marked = firstMarked(lines, mark);
  const under = useSource(source, textW, size);
  // landscape: when the quote leaves a column free on its right, the source stands there (on one row or two),
  // so the strip of paper is one row lower and the footage keeps about two thirds of the frame
  const quoteH = oneRow ? shown.length * size * LH : boxH;
  const quoteW = wide ? Math.min(textW, (oneRow ? widthOf(shown[0], size, s.font.displayWeight, s.font.display) : twoRowWidth(shown[0], size, s.font.displayWeight, s.font.display)) * 1.08) : textW;
  const sideW = textW - quoteW - 0.35 * size;
  // on one row, or two when the column is narrow: never a tall stack of single words
  const sideRoom = sideW - 0.2 * size - s.shape.stroke;
  const sideRows = widthOf(source, short * 0.042, s.font.bodyWeight, s.font.body) <= sideRoom || quoteH < 2 * size ? 1 : 2;
  const sideUnit = (sideRows === 1 ? widthOf(source, 100, s.font.bodyWeight, s.font.body) : twoRowWidth(source, 100, s.font.bodyWeight, s.font.body) * 1.08) / 100;
  const sidePx = !wide || sideW < short * 0.2 ? 0 : Math.min(short * 0.042, sideRoom / sideUnit);
  const side = sidePx >= Math.max(floor, short * 0.03);
  const px = side ? sidePx : under.px;
  const textH = quoteH + (side ? 0 : under.h) + (wide ? 0 : (disc + 0.22) * size);
  // each word is inked in turn; a line starts when the voice reaches it and never runs into the next line's start
  const count = (l: string) => l.split(/\s+/).filter(Boolean).length;
  // a long quote is read faster, so it is inked by about 60% of the scene and the source still gets its time
  const read = Math.min(READ, Math.max(0.04, (layerSeconds * 0.6 - 0.35) / Math.max(1, lines.reduce((sum, l) => sum + count(l), 0))));
  let n = 0;
  const starts = lines.map((l) => { const at = 0.35 + n * read; n += count(l); return at; });
  const lineAt = (i: number) => itemTime(itemTimes, i, starts[i]);
  const toks: Tok[][] = lines.map((line, i) => {
    const parts = i === marked ? splitMark(line, mark) : null;
    const segs: [string, boolean][] = parts ? [[parts[0], false], [parts[1], true], [parts[2], false]] : [[line, false]];
    const words = segs.flatMap(([seg, hit]) => seg.split(/\s+/).filter(Boolean).map((w) => ({text: w, hit})));
    const step = i < lines.length - 1 ? Math.min(read, Math.max(0.02, (lineAt(i + 1) - lineAt(i)) / Math.max(1, words.length))) : read;
    return words.map((w, j) => ({...w, at: lineAt(i) + j * step}));
  });
  const last = toks.flat().reduce((m, w) => Math.max(m, w.at), 0);
  const srcAt = Math.max(0, Math.min(last + K.enter, layerSeconds - 1.4));
  const out = exitAt(t, layerSeconds, K);
  const k = Math.min(1, t / Math.max(0.1, layerSeconds));
  const top = content.y + textH + pad;
  const radius = s.shape.radius * 1.6;
  const word = (w: Tok, j: number) => {
    const p = enterAt(t, w.at, K, K.enter * 0.5);
    return <React.Fragment key={j}>{j > 0 ? ' ' : null}<span style={{display: 'inline-block', opacity: 0.2 + 0.8 * p, transform: 'translateY(' + Math.sin(p * Math.PI) * -0.07 + 'em)'}}>{w.text}</span></React.Fragment>;
  };
  const row = (row: Tok[], i: number) => {
    const runs = row.reduce<Tok[][]>((a, w) => { const r = a[a.length - 1]; if (r && r[0].hit === w.hit) r.push(w); else a.push([w]); return a; }, []);
    return (
      <div key={i}>
        {runs.map((run, r) => (
          <React.Fragment key={r}>{r > 0 ? ' ' : null}
            {run[0].hit ? (
              // the stroke under the emphasised phrase is a background, so the phrase can wrap like any other text
              <span style={{...emphasisType(s), backgroundImage: 'linear-gradient(' + s.color.accent + ', ' + s.color.accent + ')', backgroundRepeat: 'no-repeat', backgroundPosition: '0 90%',
                backgroundSize: enterAt(t, run[run.length - 1].at + K.enter * 0.4, K, K.enter * 1.2) * 100 + '% 0.2em'}}>{run.map(word)}</span>
            ) : run.map(word)}
          </React.Fragment>
        ))}
      </div>
    );
  };
  return (
    <AbsoluteFill style={{background: s.color.ground}}>
      {/* the footage runs to the frame's edges and through the caption band: captions are white and only footage may lie under them */}
      <Backdrop src={src} from={from} focus={[focusX, focusY]} scale={1.1 - 0.06 * k}
        style={{top, height: area.height - top, borderRadius: radius + 'px ' + radius + 'px 0 0'}} />
      <MediaCredit src={src} at="top" style={{top: top + pad * 0.3, width: content.w - pad * 0.3}} />
      <div style={{position: 'absolute', left: content.x, top: content.y, width: content.w, display: 'flex', flexDirection: wide ? 'row' : 'column', gap: (wide ? 0.4 : 0.22) + 'em',
        color: s.color.ink, opacity: out, ...displayType(s, size)}}>
        <div style={{marginTop: wide ? (LH - disc) / 2 + 'em' : 0}}><QuoteMark d={disc} pop={pop(0.05)} /></div>
        <div style={{flex: side ? 'none' : 1, width: side ? quoteW : undefined, minWidth: 0}}>
          <div style={{whiteSpace: oneRow ? 'nowrap' : undefined}}>{(wide ? [toks.flat()] : toks).map(row)}</div>
          {side ? null : <Source source={source} px={px} at={srcAt} />}
        </div>
        {side ? <div style={{flex: 'none', width: sideW, marginLeft: 'auto', alignSelf: 'flex-end', paddingBottom: '0.16em'}}><Source source={source} px={px} at={srcAt} side /></div> : null}
      </div>
    </AbsoluteFill>
  );
};

const SourceQuote: React.FC<P> = (p) => (p.layout === 'bubble' ? <Bubble {...p} /> : <Page {...p} />);

export default defineScene({component: SourceQuote, schema, ownsExit: true});
