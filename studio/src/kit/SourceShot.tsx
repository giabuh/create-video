import React from 'react';
import {Easing, Img, interpolate, staticFile} from 'remotion';
import {useKit} from './context';
import {Credit} from './Footage';
import {useSeconds} from './tokens';

const HIGHLIGHT = 'rgba(255, 212, 0, 0.45)';
const DRAW_SECONDS = 0.9; // the whole quote; each line takes its share by width

// A source shot from tools/sources.py shot: the image at its own aspect (so quoteRects line up), a highlighter that
// draws across the quote's line boxes in reading order from `delay`, and the credit "Nguồn: <publisher>" under it.
export const SourceShot: React.FC<{src: string; delay?: number; style?: React.CSSProperties}> = ({src, delay = 0.3, style}) => {
  const {mediaMeta} = useKit();
  const t = useSeconds();
  const meta = mediaMeta[src];
  const rects = meta?.quoteRects ?? [];
  const total = rects.reduce((sum, r) => sum + r[2], 0) || 1;
  let start = delay;
  const marks = rects.map(([x, y, w, h], i) => {
    const from = start;
    const dur = (DRAW_SECONDS * w) / total;
    start += dur;
    const p = interpolate(t, [from, from + dur], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.inOut(Easing.quad)});
    return (
      <div key={i} style={{position: 'absolute', left: `${x * 100}%`, top: `${y * 100}%`, width: `${w * p * 100}%`, height: `${h * 100}%`,
        background: HIGHLIGHT, mixBlendMode: 'multiply', borderRadius: 4}} />
    );
  });

  return (
    <div
      data-media-src={src}
      style={{position: 'relative', width: '100%', aspectRatio: meta ? `${meta.width} / ${meta.height}` : undefined, ...style}}
    >
      <Img src={staticFile(`library/${src}`)}
        style={meta ? {position: 'absolute', inset: 0, width: '100%', height: '100%', display: 'block'} : {width: '100%', display: 'block'}} />
      {marks}
      <Credit src={src} style={{position: 'absolute', left: 0, top: '100%', marginTop: 8}} />
    </div>
  );
};
