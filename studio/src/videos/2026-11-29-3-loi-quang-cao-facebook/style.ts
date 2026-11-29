// Tokens, palette and layout math for "Review desk" (2026-11-29-3-loi-quang-cao-facebook).
import type React from 'react';
import {Easing, spring, useVideoConfig} from 'remotion';
import {fontFamily, paperSerif} from '../../fonts';
import {enterAt, makeTokens, type Kit} from '../../kit';

export const K = makeTokens({
  enter: 0.5,
  stagger: 0.12,
  ease: Easing.bezier(0.2, 0.8, 0.2, 1),
  spring: {damping: 14, stiffness: 170, mass: 0.8},
});

export const C = {
  paper: '#F2F5FF',
  ink: '#0B1530',
  royal: '#1E3A8A',
  sun: '#FFD400',
  white: '#FFFFFF',
  no: '#E5484D',
  yes: '#1F9D6B',
  mute: '#C9D3EE',
  soft: '#E4EAFB',
  mutedText: '#6B7699',
} as const;

export const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

export const prog = (t: number, at: number, dur: number = K.enter) => enterAt(t, at, K, dur);

export const useSpringK = (t: number, at: number) => {
  const {fps} = useVideoConfig();
  return spring({frame: Math.max(0, Math.round((t - at) * fps)), fps, config: K.spring});
};

export const cardRect = (kit: Kit) => {
  const {content} = kit;
  const padX = 16;
  const x = content.x + padX;
  const w = content.w - padX * 2;
  const y = content.y + 84;
  const h = Math.min(944, content.h - 116);
  const tagR = 66;
  const badgeR = 70;
  return {
    card: {x, y, w, h},
    tag: {cx: x + tagR + 10, cy: y - 6, r: tagR},
    badge: {cx: x + w - badgeR - 10, cy: y - 6, r: badgeR},
  };
};

export const head = (size: number, color: string = C.ink): React.CSSProperties => ({
  fontFamily,
  fontWeight: 800,
  fontSize: size,
  lineHeight: 1.28,
  color,
});

export const numeral = (size: number, color: string = C.ink): React.CSSProperties => ({
  fontFamily: paperSerif,
  fontWeight: 700,
  fontSize: size,
  lineHeight: 1.05,
  color,
});
