// Shared by every scene template: text sizing in the style's font, the emphasised phrase, footage with a slow move.
// Not a scene template itself (no meta.json). Look comes from useStyle() only, as in every index.tsx.
import React from 'react';
import {AbsoluteFill, spring, useVideoConfig} from 'remotion';
import {fitFontSize, useFontsLoaded} from '../fit';
import {Credit, Footage, useKit, useSeconds} from '../kit';
import {useStyle, type VideoStyle} from '../styles';

/** Line height of display text: the bundled fonts need about 1.28em for stacked Vietnamese diacritics; 1.2 plus mask padding keeps them. */
export const LH = 1.2;

/** Font size (px, never under the size floor) at which the lines fit the box in the style's display font, the lines as shown,
 *  and whether each line stays on one row. The author's lines are kept whole unless that would shrink the type under 70% of max. */
export const useFitLines = (lines: string[], width: number, height: number, max: number, o: {wrap?: boolean; lineHeight?: number; padX?: number} = {}) => {
  const s = useStyle();
  const {floor} = useKit();
  const loaded = useFontsLoaded();
  const shown = s.font.upper ? lines.map((l) => l.toLocaleUpperCase('vi')) : lines;
  const min = Math.ceil(floor);
  // 6% spare width: the emphasised phrase is set in another face and measured in the display face
  const fit = (wrap: boolean) => fitFontSize({text: shown.join('\n'), maxSize: Math.max(max, min), minSize: min, width: width * 0.94, height,
    weight: s.font.displayWeight, family: s.font.display, lineHeight: o.lineHeight ?? LH, wrap, padX: o.padX ?? 0});
  if (!loaded) return {size: min, shown, oneRow: true};
  const whole = fit(false);
  if (o.wrap === false || whole >= max * 0.7) return {size: whole, shown, oneRow: true};
  return {size: Math.max(whole, fit(true)), shown, oneRow: false};
};

/** As useFitLines, for items that each sit in their own box of width x height (columns, one flap per item): the size at which every
 *  item fits its box. One row is kept while it costs no more than `keep` of the largest size; `pad` is the room beside the text, in em. */
export const useFitItems = (items: string[], width: number, height: number, max: number, pad: number, keep = 0.7) => {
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

/** [before, phrase, after] when the line contains the emphasised phrase (case-insensitive), else null. */
export const splitMark = (line: string, mark?: string): [string, string, string] | null => {
  const m = mark?.trim();
  if (!m) return null;
  const i = line.toLocaleLowerCase('vi').indexOf(m.toLocaleLowerCase('vi'));
  return i < 0 ? null : [line.slice(0, i), line.slice(i, i + m.length), line.slice(i + m.length)];
};

export const displayType = (s: VideoStyle, size: number): React.CSSProperties => ({
  fontFamily: s.font.display, fontWeight: s.font.displayWeight, fontSize: size, lineHeight: LH, letterSpacing: '-0.02em', textWrap: 'balance',
});
/** The emphasised phrase: the style's emphasis face, slightly larger so its x-height matches the display face. */
export const emphasisType = (s: VideoStyle): React.CSSProperties => ({
  fontFamily: s.font.emphasis, fontWeight: s.font.emphasisWeight, fontStyle: s.font.emphasisItalic ? 'italic' : 'normal',
  fontSize: '1.06em', letterSpacing: '-0.01em',
});

/** Index of the first item that contains the emphasised phrase (-1 when none): only that item is emphasised. */
export const firstMarked = (items: string[], mark?: string) => items.findIndex((l) => splitMark(l, mark) !== null);

/** A text with its emphasised phrase (if it has one): the stroke under the phrase is a background, so the phrase can wrap like any other text. */
export const Marked: React.FC<{text: string; mark?: string; drawn: number; stroke?: string}> = ({text, mark, drawn, stroke}) => {
  const s = useStyle();
  const parts = splitMark(text, mark);
  if (!parts) return <>{text}</>;
  const c = stroke ?? s.color.accent; // on an accent fill the caller passes another light colour
  return (
    <>{parts[0]}
      <span style={{...emphasisType(s), backgroundImage: `linear-gradient(${c}, ${c})`, backgroundRepeat: 'no-repeat',
        backgroundPosition: '0 90%', backgroundSize: `${drawn * 100}% 0.2em`}}>{parts[1]}</span>{parts[2]}</>
  );
};

/** 0 -> 1 with the style's spring (a small overshoot), starting at `at` seconds. */
export const useSpringAt = () => {
  const s = useStyle();
  const t = useSeconds();
  const {fps} = useVideoConfig();
  return (at: number) => spring({frame: (t - at) * fps, fps, config: s.motion.spring});
};

/** Cover footage with a slow move (scale and x% shift given per frame by the caller) around `origin` (default: the focus point).
 *  Its built-in credit is off because it would be scaled and clipped: always pair it with MediaCredit. */
export const Backdrop: React.FC<{src: string; from?: number; focus: [number, number]; origin?: [number, number]; scale: number; x?: number; style?: React.CSSProperties}> = ({src, from, focus, origin = focus, scale, x = 0, style}) => (
  <AbsoluteFill style={{overflow: 'hidden', ...style}}>
    <AbsoluteFill style={{transform: `translateX(${x}%) scale(${scale})`, transformOrigin: `${origin[0] * 100}% ${origin[1] * 100}%`}}>
      <Footage src={src} from={from} focus={focus} credit="none" />
    </AbsoluteFill>
  </AbsoluteFill>
);

/** Credit of web media (nothing for local footage), unscaled and in the style's own surface, ink and body face,
 *  in the top or bottom right corner of the content zone (or of the box given by `style`), whichever the text leaves free. */
export const MediaCredit: React.FC<{src: string; at: 'top' | 'bottom'; style?: React.CSSProperties}> = ({src, at, style}) => {
  const s = useStyle();
  const {content} = useKit();
  return (
    <div style={{position: 'absolute', left: content.x, top: content.y, width: content.w, height: content.h, display: 'flex',
      justifyContent: 'flex-end', alignItems: at === 'top' ? 'flex-start' : 'flex-end', ...style}}>
      <Credit src={src} style={{background: s.color.surface, color: s.color.ink, fontFamily: s.font.body}} />
    </div>
  );
};
