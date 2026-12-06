import React from 'react';
import {useSeconds} from '../../kit';
import {BUBBLE_SHADOW, C, bubbleStyle, useSpringK, type Side} from './style';

/** Navy chat wall with a faint tiled speech-bubble outline texture (the video's one texture). */
export const Stage: React.FC<{children?: React.ReactNode}> = ({children}) => {
  const t = useSeconds();
  const d = (t * 5) % 120;
  return (
    <div style={{position: 'absolute', inset: 0, overflow: 'hidden', background: `linear-gradient(170deg, ${C.ink}, #12275F)`}}>
      <svg width="100%" height="100%" style={{position: 'absolute', inset: 0}}>
        <defs>
          <pattern id="bubbles" width="120" height="120" patternUnits="userSpaceOnUse" patternTransform={`translate(${d} ${d * 0.6})`}>
            <path d="M14 22a10 10 0 0 1 10-10h34a10 10 0 0 1 10 10v20a10 10 0 0 1-10 10H34l-12 12v-12h-0a8 8 0 0 1-8-8z" fill="none" stroke="#EEF3FF" strokeOpacity={0.07} strokeWidth={3} />
            <circle cx="92" cy="92" r="6" fill="#EEF3FF" fillOpacity={0.06} />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#bubbles)" />
      </svg>
      {children}
    </div>
  );
};

/** Spring pop-in on `at`: scale 0.86 -> 1 and a 24 px rise, origin at the tail side. */
export const Pop: React.FC<{at: number; side?: Side; style?: React.CSSProperties; children?: React.ReactNode}> = ({at, side = 'in', style, children}) => {
  const t = useSeconds();
  const s = useSpringK(t, at);
  if (t < at) return null;
  const p = Math.min(1, s);
  return (
    <div
      style={{
        position: 'absolute',
        opacity: Math.min(1, s * 3),
        transform: `translateY(${(1 - p) * 24}px) scale(${0.86 + 0.14 * Math.min(1.06, s)})`,
        transformOrigin: side === 'out' ? '100% 100%' : '0% 100%',
        ...style,
      }}
    >
      {children}
    </div>
  );
};

/** A bubble box (no content measuring: pass width/height). */
export const Bubble: React.FC<{side: Side; at: number; left: number; top: number; w: number; h: number; style?: React.CSSProperties; children?: React.ReactNode}> = ({
  side,
  at,
  left,
  top,
  w,
  h,
  style,
  children,
}) => (
  <Pop at={at} side={side} style={{left, top, width: w, height: h}}>
    <div style={{...bubbleStyle(side), width: '100%', height: '100%', boxSizing: 'border-box', ...style}}>{children}</div>
  </Pop>
);

/** Three bouncing dots in a bubble, visible in [from, until); `pos` = absolute position (left/right/top/bottom). */
export const Dots: React.FC<{side: Side; from: number; until: number; pos: React.CSSProperties}> = ({side, from, until, pos}) => {
  const t = useSeconds();
  if (t < from || t >= until) return null;
  return (
    <Pop at={from} side={side} style={{width: 170, height: 92, ...pos}}>
      <div style={{...bubbleStyle(side), width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 14}}>
        {[0, 1, 2].map((i) => (
          <div key={i} style={{width: 20, height: 20, borderRadius: 10, background: C.royal, opacity: 0.8, transform: `translateY(${-Math.abs(Math.sin(t * 7 - i * 0.7)) * 12}px)`}} />
        ))}
      </div>
    </Pop>
  );
};

/** Small pill label (e.g. "Minh họa"). */
export const Tag: React.FC<{text: string; style?: React.CSSProperties}> = ({text, style}) => (
  <div
    style={{
      display: 'inline-block',
      padding: '6px 18px',
      borderRadius: 999,
      background: C.ink,
      color: C.white,
      fontFamily: 'Be Vietnam Pro',
      fontWeight: 700,
      fontSize: 30,
      lineHeight: 1.3,
      whiteSpace: 'nowrap',
      boxShadow: BUBBLE_SHADOW,
      ...style,
    }}
  >
    {text}
  </div>
);
