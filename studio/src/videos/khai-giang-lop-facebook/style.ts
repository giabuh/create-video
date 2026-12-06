import type React from 'react';
import {spring, useVideoConfig} from 'remotion';
import {makeTokens} from '../../kit';

export const K = makeTokens({
  enter: 0.4,
  stagger: 0.1,
  spring: {damping: 14, stiffness: 190, mass: 0.7},
});

export const C = {
  ink: '#0B1530',
  royal: '#1E3A8A',
  sun: '#FFD400',
  white: '#FFFFFF',
  mist: '#C9D8FF',
  no: '#E5484D',
};

export const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

export const useSpringK = (t: number, at: number) => {
  const {fps} = useVideoConfig();
  return spring({frame: Math.max(0, Math.round((t - at) * fps)), fps, config: K.spring});
};

export const BUBBLE_SHADOW = '0 14px 30px rgba(0,0,0,.28)';

export type Side = 'in' | 'out' | 'ai';

export const bubbleStyle = (side: Side): React.CSSProperties => ({
  background: side === 'out' ? C.sun : side === 'ai' ? C.mist : C.white,
  color: C.ink,
  borderRadius: side === 'out' ? '46px 46px 10px 46px' : '46px 46px 46px 10px',
  boxShadow: BUBBLE_SHADOW,
});
