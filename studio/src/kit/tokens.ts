import {Easing, useCurrentFrame, useVideoConfig} from 'remotion';

export type MotionTokens = {
  enter: number;
  exit: number;
  stagger: number;
  ease: (t: number) => number;
  spring: {damping: number; stiffness: number; mass: number};
};

const DEFAULT_EASE = Easing.bezier(0.22, 1, 0.36, 1);
const DEFAULT_SPRING = {damping: 16, stiffness: 160, mass: 0.8};

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

export const makeTokens = (o?: Partial<MotionTokens>): MotionTokens => {
  const enter = o?.enter ?? 0.4;
  return {
    enter,
    exit: o?.exit ?? enter / 2,
    stagger: o?.stagger ?? 0.09,
    ease: o?.ease ?? DEFAULT_EASE,
    spring: o?.spring ? {...DEFAULT_SPRING, ...o.spring} : {...DEFAULT_SPRING},
  };
};

/** 0 -> 1 eased progress starting at `at` over `dur` (default k.enter) seconds. */
export const enterAt = (t: number, at: number, k: MotionTokens, dur?: number): number => {
  const d = dur ?? k.enter;
  if (d <= 0) return t >= at ? 1 : 0;
  return k.ease(clamp01((t - at) / d));
};

/** 1 -> 0 eased progress ending at `end` over `dur` (default k.exit) seconds. */
export const exitAt = (t: number, end: number, k: MotionTokens, dur?: number): number => {
  const d = dur ?? k.exit;
  if (d <= 0) return t >= end ? 0 : 1;
  const start = end - d;
  if (t <= start) return 1;
  if (t >= end) return 0;
  return 1 - k.ease(clamp01((t - start) / d));
};

export const useSeconds = (): number => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  return frame / fps;
};
