import type React from 'react';
import {spring, useVideoConfig} from 'remotion';
import {widthOf} from '../../fit';
import {headingFamily} from '../../fonts';
import {makeTokens} from '../../kit';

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

export const useSpringK = (t: number, at: number) => {
  const {fps} = useVideoConfig();
  return spring({frame: Math.max(0, Math.round((t - at) * fps)), fps, config: K.spring});
};

export const posterStyle = (size: number): React.CSSProperties => ({
  fontFamily: headingFamily,
  fontWeight: 900,
  textTransform: 'uppercase',
  fontSize: size,
  lineHeight: 1.2,
  color: C.chalk,
  whiteSpace: 'nowrap',
  WebkitTextStroke: `${size * 0.065}px ${C.ink}`,
  paintOrder: 'stroke fill',
  textShadow: `${size * 0.03}px ${size * 0.045}px 0 ${C.ink}`,
});

export const posterFit = (text: string, maxWidth: number, maxSize: number): number =>
  Math.min(maxSize, Math.floor((maxWidth / widthOf(text.toUpperCase(), 100, 900, headingFamily)) * 100));

export type Pose = {cx: number; cy: number; rx: number; ry: number; rot: number};

export const lerpPose = (a: Pose, b: Pose, p: number): Pose => ({
  cx: a.cx + (b.cx - a.cx) * p,
  cy: a.cy + (b.cy - a.cy) * p,
  rx: a.rx + (b.rx - a.rx) * p,
  ry: a.ry + (b.ry - a.ry) * p,
  rot: a.rot + (b.rot - a.rot) * p,
});

export const fbPose = (cx: number, contentW: number): Pose => {
  const s = posterFit('Facebook', Math.min(680, contentW - 140), 240);
  return {cx, cy: 730, rx: widthOf('FACEBOOK', s, 900, headingFamily) / 2 + 52, ry: s * 0.64, rot: -2};
};

export const badgeMetrics = (cx: number) => {
  const badge = {cx, cy: 380, r: 120};
  const ring: Pose = {cx: badge.cx, cy: badge.cy, rx: badge.r + 44, ry: badge.r + 44, rot: 0};
  return {badge, ring};
};

export const knobPos = (contentX: number, contentY: number, contentW: number) => {
  const card = {x: contentX + 8, y: contentY + 48, w: contentW - 16, h: 950};
  const track = {x: 90, w: card.w - 190, y: 810};
  return {card, track, knob: {x: card.x + 5 + track.x + track.w * 0.8, y: card.y + 5 + track.y}};
};
