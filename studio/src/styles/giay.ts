// "Trang giấy": the second video style, for knowledge-sharing videos. An editorial paper look after docs/style/paper.md:
// upright bold serif headlines with the one emphasised phrase in upright sans, cream paper and ink-navy text, thin strokes and
// near-square corners, and an unhurried motion that settles without a bounce.
// Nothing comes from the brand: the terracotta accent is the style's own, so a knowledge video does not repeat the ad palette.
// Text on the accent is ink, not paper: templates switch a phrase to accentInk while its accent fill is still sweeping in over the surface.
import {Easing} from 'remotion';
import {fontFamily, paperSerif} from '../fonts';
import {makeTokens} from '../kit/tokens';
import type {StyleDef} from './index';

const INK = '#1E2433', PAPER = '#F1ECE1', CARD = '#FBF8F1', TERRA = '#E27B52';

export const giay: StyleDef = () => ({
  id: 'giay',
  color: {
    ground: PAPER, surface: CARD, ink: INK, inkOnMedia: CARD, muted: 'rgba(30, 36, 51, 0.64)',
    accent: TERRA, accentInk: INK, accentOnMedia: '#FFC9A6',
    scrim: 'rgba(30, 36, 51, 0.72)',
  },
  font: {
    display: paperSerif, body: fontFamily, displayWeight: 700, bodyWeight: 400, upper: false,
    emphasis: fontFamily, emphasisWeight: 700, emphasisItalic: false,
  },
  shape: {radius: 6, stroke: 4},
  motion: makeTokens({enter: 0.6, stagger: 0.12, ease: Easing.bezier(0.65, 0, 0.35, 1), spring: {damping: 24, stiffness: 120, mass: 1}}),
});
