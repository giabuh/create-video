// One statement to remember, with footage. band: an accent line is drawn across the frame and opens into a light band; words rise in.
// sheet: a paper page; the footage settles into a rounded window under the text; lines come into focus. Landscape sets the lines on one row.
import React from 'react';
import {AbsoluteFill} from 'remotion';
import {auditRole, enterAt, exitAt, itemTime, itemsAtShape, useKit, useSeconds} from '../../kit';
import {choice, lines, media, numDefault, optText, z, type MotionProps} from '../../motion/schema';
import {useStyle} from '../../styles';
import {defineScene} from '../define';
import {Backdrop, MediaCredit, displayType, emphasisType, splitMark, useFitLines} from '../shared';

const schema = z.object({
  layout: choice('Bố cục', ['band', 'sheet'], 'band', {band: 'Dải chữ ngang hình', sheet: 'Chữ trên nền giấy'}),
  lines: lines('Các dòng chữ (mỗi dòng một cụm nghĩa)'),
  mark: optText('Cụm từ nhấn (có trong một dòng)'),
  src: media('Hình quay'),
  from: numDefault('Bắt đầu từ giây', 0, {min: 0, step: 0.1}),
  focusX: numDefault('Tâm hình ngang', 0.5, {min: 0, max: 1, step: 0.05}),
  focusY: numDefault('Tâm hình dọc', 0.5, {min: 0, max: 1, step: 0.05}),
  ...itemsAtShape,
});
type P = MotionProps<typeof schema>;

type Tok = {text: string; hit: boolean; line: number; at: number};
/** Every word with the line it came from, whether it is in the emphasised phrase, and when it appears (`step` seconds after the word before it). */
const tokensOf = (rows: string[], mark: string | undefined, lineAt: (i: number) => number, step: number): Tok[][] => rows.map((row, line) => {
  const parts = splitMark(row, mark);
  const segs: [string, boolean][] = parts ? [[parts[0], false], [parts[1], true], [parts[2], false]] : [[row, false]];
  const words = segs.flatMap(([text, hit]) => text.split(/\s+/).filter(Boolean).map((w) => ({text: w, hit})));
  return words.map((w, n) => ({...w, line, at: lineAt(line) + n * step}));
});
/** Runs of consecutive words that share "emphasised or not" (and, with byLine, the source line). */
const runsOf = (toks: Tok[], byLine = false): Tok[][] => toks.reduce<Tok[][]>((runs, tok) => {
  const run = runs[runs.length - 1];
  if (run && run[0].hit === tok.hit && (!byLine || run[0].line === tok.line)) run.push(tok); else runs.push([tok]);
  return runs;
}, []);
/** Vertical: the author's lines. Landscape: one row, so the text uses the width instead of the height. */
const useRows = (raw: string[], wide: boolean) => {
  const s = useStyle();
  const lines = s.font.upper ? raw.map((l) => l.toLocaleUpperCase('vi')) : raw;
  return {lines, rows: wide ? [lines.join(' ')] : lines};
};

const Band: React.FC<P> = ({lines: raw, mark, itemTimes, layerSeconds, area, src, from, focusX, focusY}) => {
  const s = useStyle();
  const K = s.motion;
  const {content, short} = useKit();
  const t = useSeconds();
  const wide = area.width > area.height;
  const {lines, rows} = useRows(raw, wide);
  const {size, oneRow} = useFitLines(rows, content.w, content.h * 0.36, short * 0.1);
  const k = Math.min(1, t / Math.max(0.1, layerSeconds));
  const out = exitAt(t, layerSeconds, K, K.enter * 0.6);
  const drawn = enterAt(t, 0.05, K, 0.45);
  const open = enterAt(t, 0.38, K, 0.5) * out;
  const toks = tokensOf(lines, mark, (i) => itemTime(itemTimes, i, 0.7 + i * 0.45), K.stagger);
  const word = (tok: Tok, j: number) => {
    const p = enterAt(t, tok.at, K);
    return <React.Fragment key={j}>{j > 0 ? ' ' : null}<span style={{display: 'inline-block', opacity: p, transform: `translateY(${(1 - p) * 0.45}em)`}}>{tok.text}</span></React.Fragment>;
  };
  return (
    <AbsoluteFill>
      <Backdrop src={src} from={from} focus={[focusX, focusY]} scale={1.08} x={-1.5 + 3 * k} />
      <MediaCredit src={src} at="bottom" />
      {/* high in the content zone: in classroom footage that is wall and ceiling, people stay below */}
      <div style={{position: 'absolute', left: 0, width: area.width, top: content.y + content.h * (wide ? 0.05 : 0.08)}}>
        <div style={{background: s.color.surface, color: s.color.ink, clipPath: `inset(${(1 - open) * 50}% 0)`,
          padding: `${size * 0.5}px ${area.width - content.x - content.w}px ${size * 0.5}px ${content.x}px`, ...displayType(s, size)}}>
          <div style={{opacity: out, whiteSpace: oneRow ? 'nowrap' : undefined}}>
            {(wide ? [toks.flat()] : toks).map((row, i) => (
              <div key={i}>
                {runsOf(row).map((run, r) => {
                  if (!run[0].hit) return <React.Fragment key={r}>{r > 0 ? ' ' : null}{run.map(word)}</React.Fragment>;
                  // the highlighter sweeps once the last emphasised word has landed
                  const swept = enterAt(t, run[run.length - 1].at + K.enter * 0.8, K, K.enter * 1.1);
                  return (
                    <React.Fragment key={r}>{r > 0 ? ' ' : null}
                      {/* the highlighter is a background, so the phrase can wrap like any other text */}
                      <span style={{padding: '0 0.14em', margin: '0 -0.14em', borderRadius: s.shape.radius * 0.2, boxDecorationBreak: 'clone', WebkitBoxDecorationBreak: 'clone',
                        backgroundImage: `linear-gradient(${s.color.accent}, ${s.color.accent})`, backgroundRepeat: 'no-repeat', backgroundPosition: '0 55%',
                        backgroundSize: `${swept * 100}% 80%`, color: swept > 0.5 ? s.color.accentInk : s.color.ink, ...emphasisType(s)}}>{run.map(word)}</span>
                    </React.Fragment>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
        <div {...auditRole('decorative')} style={{position: 'absolute', left: 0, right: 0, top: `${50 + 50 * open}%`, height: s.shape.stroke, marginTop: -s.shape.stroke / 2,
          background: s.color.accent, transform: `scaleX(${drawn * out})`, transformOrigin: 'left'}} />
      </div>
    </AbsoluteFill>
  );
};

const Sheet: React.FC<P> = ({lines: raw, mark, itemTimes, layerSeconds, area, src, from, focusX, focusY}) => {
  const s = useStyle();
  const K = s.motion;
  const {content, short} = useKit();
  const t = useSeconds();
  const wide = area.width > area.height;
  const pad = short * 0.05;
  const rule = short * 0.055; // room the accent rule above the text takes
  const {lines, rows} = useRows(raw, wide);
  const box = {w: content.w, h: content.h * (wide ? 0.3 : 0.42)};
  const {size, oneRow} = useFitLines(rows, box.w, box.h - rule, short * 0.104);
  const textH = oneRow ? rule + rows.length * size * 1.2 : box.h;
  const p = enterAt(t, 0, K, 0.7);
  const out = exitAt(t, layerSeconds, K);
  const k = Math.min(1, t / Math.max(0.1, layerSeconds));
  const lineAt = (i: number) => itemTime(itemTimes, i, 0.5 + i * 0.35);
  const toks = tokensOf(lines, mark, lineAt, 0);
  const radius = s.shape.radius * 1.6;
  // A paper page: the footage starts full-frame and settles into a rounded window under the text. The window includes the
  // caption band, because captions are white and only footage may lie under them.
  const top = content.y + textH + pad, bottom = wide ? short * 0.025 : content.x;
  return (
    <AbsoluteFill style={{background: s.color.ground}}>
      <Backdrop src={src} from={from} focus={[focusX, focusY]} scale={1.1 - 0.06 * k}
        style={{top: p * top, left: p * content.x, width: area.width - 2 * p * content.x, height: area.height - p * (top + bottom), borderRadius: p * radius}} />
      {/* in the window's top corner: usually wall or ceiling, and clear of the captions */}
      <MediaCredit src={src} at="top" style={{top: top + pad * 0.3, width: content.w - pad * 0.3}} />
      <div style={{position: 'absolute', left: content.x, top: content.y, width: box.w, whiteSpace: oneRow ? 'nowrap' : undefined, color: s.color.ink, opacity: out, ...displayType(s, size)}}>
        <div {...auditRole('decorative')} style={{width: size * 1.3, height: s.shape.stroke, marginBottom: rule - s.shape.stroke, background: s.color.accent,
          transform: `scaleX(${enterAt(t, 0.35, K, K.enter * 1.2)})`, transformOrigin: 'left'}} />
        {(wide ? [toks.flat()] : toks).map((row, i) => (
          <div key={i}>
            {runsOf(row, true).map((run, r) => {
              // each source line comes into focus at its own time, also when landscape sets them on one row
              const q = enterAt(t, run[0].at, K, K.enter * 1.3);
              // the stroke under the emphasised phrase is a background, so the phrase can wrap like any other text
              const stroke: React.CSSProperties = run[0].hit ? {...emphasisType(s), backgroundImage: `linear-gradient(${s.color.accent}, ${s.color.accent})`,
                backgroundRepeat: 'no-repeat', backgroundPosition: '0 90%', backgroundSize: `${enterAt(t, lineAt(lines.length - 1) + K.enter, K, K.enter * 1.2) * 100}% 0.2em`} : {};
              return (
                <React.Fragment key={r}>{r > 0 ? ' ' : null}
                  <span style={{display: oneRow ? 'inline-block' : 'inline', opacity: q, filter: q < 1 ? `blur(${(1 - q) * size * 0.16}px)` : undefined,
                    transform: oneRow ? `translateY(${(1 - q) * 0.2}em)` : undefined, ...stroke}}>{run.map((w) => w.text).join(' ')}</span>
                </React.Fragment>
              );
            })}
          </div>
        ))}
      </div>
    </AbsoluteFill>
  );
};

const KeyStatement: React.FC<P> = (p) => (p.layout === 'band' ? <Band {...p} /> : <Sheet {...p} />);

export default defineScene({component: KeyStatement, schema, ownsExit: true});
