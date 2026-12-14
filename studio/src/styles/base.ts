// Neutral placeholder style: brand colours as they are, the bundled font, default motion. No design of its own.
import {fontFamily} from '../fonts';
import {makeTokens} from '../kit/tokens';
import type {StyleDef} from './index';

export const base: StyleDef = ({colors}) => ({
  id: 'base',
  color: {
    ground: colors.background, surface: colors.surface, ink: colors.text, inkOnMedia: '#FFFFFF',
    muted: `color-mix(in srgb, ${colors.text} 65%, transparent)`, accent: colors.accent, accentInk: colors.background,
    scrim: 'rgba(0,0,0,0.55)',
  },
  font: {display: fontFamily, body: fontFamily, displayWeight: 800, bodyWeight: 400, upper: false},
  shape: {radius: 24, stroke: 4},
  motion: makeTokens(),
});
