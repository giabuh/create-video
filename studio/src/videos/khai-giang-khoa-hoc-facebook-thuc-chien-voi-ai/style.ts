import type React from 'react';
import {spring} from 'remotion';
import {makeTokens} from '../../kit';

export const FPS = 30;
export const K = makeTokens({
  enter: 0.5,
  stagger: 0.05,
  spring: {damping: 13, stiffness: 140, mass: 0.9},
});

export const C = {
  ink: '#0B1530',
  navy: '#0B1530',
  blue: '#1E3A8A',
  blue2: '#2B50C8',
  yellow: '#FFD400',
  white: '#FFFFFF',
  zalo: '#0068FF',
  fb: '#1877F2',
};

export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a: number, b: number, p: number) => a + (b - a) * p;
export const blink = (t: number) => (Math.floor(t * 2.4) % 2 === 0 ? 1 : 0.08);
export const pulse = (t: number, period = 1.2) => 0.5 + 0.5 * Math.sin((t / period) * Math.PI * 2);

/* ---------- named springs (no ad-hoc springs anywhere) ---------- */
export const SPRINGS = {
  soft: {damping: 13, stiffness: 140, mass: 0.9},   // cards, panels: slight overshoot
  snap: {damping: 12, stiffness: 260, mass: 0.7},   // chips, checks: quick pop
  slam: {damping: 9, stiffness: 190, mass: 0.8},    // stamps: overshoot then settle
  calm: {damping: 22, stiffness: 120, mass: 1},     // big layout moves, no wobble
} as const;
export const springAt = (t: number, at: number, kind: keyof typeof SPRINGS = 'soft'): number =>
  t <= at ? 0 : spring({frame: (t - at) * FPS, fps: FPS, config: SPRINGS[kind]});

/** Entrance (spring + blur-to-sharp + rotateX tilt) and optional fast exit (<=0.2s). Returns style (filter/opacity omitted when settled so backdrop-filter children render). */
export const rise = (
  t: number, at: number,
  o: {dx?: number; dy?: number; tilt?: number; blur?: number; from?: number; out?: number; kind?: keyof typeof SPRINGS} = {},
): React.CSSProperties => {
  const p = springAt(t, at, o.kind ?? 'soft');
  const pc = clamp(p);
  const out = o.out !== undefined ? clamp((t - (o.out - 0.18)) / 0.18) : 0;
  const from = o.from ?? 0.94;
  const settled = t >= at + 1.2 && out === 0;
  const op = clamp(pc * 2.6) * (1 - out);
  const blurPx = (1 - pc) * (o.blur ?? 14) + out * 10;
  const sc = (from + (1 - from) * p) * (1 - 0.04 * out);
  const tilt = (1 - p) * (o.tilt ?? 10);
  const tf = settled ? undefined :
    `perspective(1600px) translate(${(1 - p) * (o.dx ?? 0)}px, ${(1 - p) * (o.dy ?? 60)}px) rotateX(${tilt}deg) scale(${sc})`;
  return {
    opacity: op >= 0.999 ? undefined : op,
    filter: blurPx > 0.05 ? `blur(${blurPx.toFixed(2)}px)` : undefined,
    transform: tf,
    transformOrigin: '50% 60%',
  };
};

/** Diagonal light sweep progress 0..1 over `dur` after `at` (>1 / <0 means not visible). */
export const sweepAt = (t: number, at: number, dur = 0.9) => (t - at) / dur;
/** Slam: scale 1.8 -> 1 with overshoot, shake 3 frames, returns {scale, dx, dy, p}. */
export const slam = (t: number, at: number) => {
  const p = springAt(t, at, 'slam');
  const s = lerp(1.8, 1, p);
  const f = (t - at) * FPS;
  const k = f >= 3 && f < 6 ? 1 - (f - 3) / 3 : 0; // shake lands when the stamp hits
  return {scale: s, dx: Math.sin(f * 4) * 9 * k, dy: Math.cos(f * 5) * 7 * k, p: clamp(p * 4), f};
};

export const GLASS: React.CSSProperties = {
  background: 'linear-gradient(155deg, rgba(255,255,255,.21), rgba(255,255,255,.12))',
  backdropFilter: 'blur(28px) saturate(1.5) brightness(.56)',
  WebkitBackdropFilter: 'blur(28px) saturate(1.5) brightness(.56)',
  border: '1.5px solid rgba(255,255,255,.45)',
  borderRadius: 44,
  boxShadow: '0 40px 90px rgba(4,9,28,.5), 0 8px 24px rgba(4,9,28,.28), inset 0 1.5px 0 rgba(255,255,255,.55), inset 0 -1px 0 rgba(255,255,255,.1)',
  boxSizing: 'border-box',
};
/** Glass on the dark gradient stages: no darkening needed. */
export const GLASS_STAGE: React.CSSProperties = {
  ...GLASS,
  background: 'linear-gradient(155deg, rgba(255,255,255,.2), rgba(255,255,255,.09))',
  backdropFilter: 'blur(28px) saturate(1.4)',
  WebkitBackdropFilter: 'blur(28px) saturate(1.4)',
};

/** Rich navy -> Sao Viet blue stage with slowly drifting light blooms. */
export const stageBg = (t: number): React.CSSProperties => ({
  background: [
    `radial-gradient(760px 640px at ${18 + 6 * Math.sin(t * 0.5)}% ${10 + 4 * Math.cos(t * 0.4)}%, rgba(88,132,255,.55), transparent 62%)`,
    `radial-gradient(820px 700px at ${88 - 6 * Math.cos(t * 0.45)}% ${92 - 5 * Math.sin(t * 0.5)}%, rgba(255,212,0,.2), transparent 60%)`,
    `radial-gradient(700px 600px at 85% 30%, rgba(46,86,210,.55), transparent 65%)`,
    `linear-gradient(165deg, #0B1530 0%, #12266A 55%, #1E3A8A 100%)`,
  ].join(','),
});
