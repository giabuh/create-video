import {spring, useVideoConfig, interpolate} from 'remotion';
import {makeTokens} from '../../kit';

export const K = makeTokens({enter: 0.45, stagger: 0.08, spring: {damping: 18, stiffness: 170, mass: 0.8}});

export const C = {
  paper: '#F3F0E8',
  ink: '#0B1530',
  navy: '#1E3A8A',
  sun: '#FFD400',
  card: '#FFFFFF',
  line: 'rgba(11,21,48,.10)',
  muted: '#5B6478',
  no: '#E5484D',
  ok: '#1F9D55',
  fb: '#1877F2',
};

/** One type scale (px at 1920x1080). */
export const T = {
  h1: {fontSize: 104, fontWeight: 800, lineHeight: 1.02, letterSpacing: '-0.02em'},
  h2: {fontSize: 68, fontWeight: 800, lineHeight: 1.08, letterSpacing: '-0.01em'},
  h3: {fontSize: 44, fontWeight: 800, lineHeight: 1.15},
  body: {fontSize: 34, fontWeight: 600, lineHeight: 1.35},
  small: {fontSize: 30, fontWeight: 700, lineHeight: 1.3},
  eyebrow: {fontSize: 30, fontWeight: 800, lineHeight: 1.2, letterSpacing: '0.12em', textTransform: 'uppercase' as const},
};

export const RADIUS = 28;
export const SHADOW = '0 2px 4px rgba(11,21,48,.06), 0 24px 48px -16px rgba(11,21,48,.22)';

export const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
export const lerp = (a: number, b: number, p: number) => a + (b - a) * p;

export const useSpringK = (t: number, at: number) => {
  const {fps} = useVideoConfig();
  return spring({frame: Math.max(0, Math.round((t - at) * fps)), fps, config: K.spring});
};

/** Post card native size; poses place its CENTRE in frame px with a scale. */
export const POST_W = 520;
export const POST_H = 700;
export type Pose = {x: number; y: number; s: number; r?: number};
export const POSE = {
  center: {x: 960, y: 475, s: 1},
  right: {x: 1430, y: 475, s: 1},
  left: {x: 490, y: 475, s: 1},
  ring: {x: 960, y: 475, s: 0.55}, // small, inside the friends ring (scene 3 end / scene 4 start)
  crowd: {x: 1420, y: 475, s: 0.62}, // out among the buyers (scene 4 end)
  dock: {x: 1560, y: 475, s: 0.78}, // beside footage (scenes 5, 8)
  corner: {x: 1690, y: 240, s: 0.38}, // tucked away
} satisfies Record<string, Pose>;

/** Eased pose between a and b over [t0, t1]. */
export const poseAt = (t: number, t0: number, t1: number, a: Pose, b: Pose): Pose => {
  const p = K.ease(clamp01((t - t0) / Math.max(0.001, t1 - t0)));
  return {x: lerp(a.x, b.x, p), y: lerp(a.y, b.y, p), s: lerp(a.s, b.s, p), r: lerp(a.r ?? 0, b.r ?? 0, p)};
};

export {interpolate};
