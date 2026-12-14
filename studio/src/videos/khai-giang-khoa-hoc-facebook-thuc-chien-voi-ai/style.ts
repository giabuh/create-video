import type React from 'react';
import {spring} from 'remotion';
import {widthOf} from '../../fit';
import {headingFamily} from '../../fonts';
import {makeTokens} from '../../kit';

/** A+ poster tokens (copied from 2026-11-29-facebook-thuc-chien-aplus so the two ads share one craft). */
export const FPS = 30;
export const K = makeTokens({
  enter: 0.45,
  stagger: 0.07,
  spring: {damping: 13, stiffness: 210, mass: 0.6},
});

export const C = {
  ink: '#0B1530',
  royal: '#1E3A8A',
  chalk: '#EEF3FF',
  marker: '#FFD400',
  mist: '#B9C8F0',
};

export const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

/** Spring progress of the shared poster spring, 0 before `at`. */
export const springAt = (t: number, at: number) =>
  t < at ? 0 : spring({frame: Math.max(0, Math.round((t - at) * FPS)), fps: FPS, config: K.spring});

export const posterStyle = (size: number, color: string = C.chalk): React.CSSProperties => ({
  fontFamily: headingFamily,
  fontWeight: 900,
  textTransform: 'uppercase',
  fontSize: size,
  lineHeight: 1.2,
  color,
  whiteSpace: 'nowrap',
  WebkitTextStroke: `${size * 0.065}px ${C.ink}`,
  paintOrder: 'stroke fill',
  textShadow: `${size * 0.03}px ${size * 0.045}px 0 ${C.ink}`,
});

export const posterWidth = (text: string, size: number) => widthOf(text.toUpperCase(), size, 900, headingFamily);

/** Largest poster size (<= maxSize) at which `text` fits `maxWidth` on one line. */
export const posterFit = (text: string, maxWidth: number, maxSize: number): number =>
  Math.min(maxSize, Math.floor((maxWidth / posterWidth(text, 100)) * 100));

export type Pose = {cx: number; cy: number; rx: number; ry: number; rot: number};

/** Marker loop around a poster word of width `w` centred at (cx, cy). */
export const ringPose = (cx: number, cy: number, w: number, size: number, rot = -2, pad = 52): Pose => ({
  cx,
  cy: cy - size * 0.03, // Vietnamese capitals carry marks above the cap height
  rx: w / 2 + pad,
  ry: size * 0.72,
  rot,
});
