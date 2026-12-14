// "Sáng rõ": the first video style, for course ads. Real footage fills the frame; type is large sentence-case
// grotesk with one emphasised phrase in italic serif; surfaces are light paper, never dark fills.
// Only the accent comes from the brand: ground, surface and ink are the style's own, so no brand can turn a card dark.
// A dark brand accent is lightened to a tint of its own hue: templates fill large blocks with the accent and set ink on it.
import {fontFamily, serifFamily} from '../fonts';
import {makeTokens} from '../kit/tokens';
import type {StyleDef} from './index';

const INK = '#15171C', PAPER = '#F5F1E8', SHEET = '#FFFDF7', WHITE = '#FFFFFF';

/** true when dark text reads on this colour; an unreadable value counts as light (brand accents are usually bright). */
const isLight = (c: string): boolean => {
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(c.trim());
  if (!m) return true;
  const h = m[1].length === 3 ? m[1].replace(/./g, (x) => x + x) : m[1];
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
  return 0.299 * r + 0.587 * g + 0.114 * b > 150;
};

/** The colour mixed with white in small steps until dark text reads on it: the hue stays, the surface becomes light. */
const lightTint = (c: string): string => {
  const h = c.trim().slice(1).replace(/^(.)(.)(.)$/, '$1$1$2$2$3$3');
  const rgb = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
  const hex = (k: number) => '#' + rgb.map((v) => Math.round(v + (255 - v) * k).toString(16).padStart(2, '0')).join('');
  for (let k = 0.05; k < 1; k += 0.05) if (isLight(hex(k))) return hex(k);
  return SHEET;
};

export const sang: StyleDef = ({colors}) => {
  const light = isLight(colors.accent);
  const accent = light ? colors.accent : lightTint(colors.accent);
  return {
    id: 'sang',
    color: {
      ground: PAPER, surface: SHEET, ink: INK, inkOnMedia: WHITE, muted: 'rgba(21, 23, 28, 0.62)',
      accent, accentInk: INK, accentOnMedia: light ? colors.accent : WHITE,
      scrim: 'rgba(9, 11, 16, 0.66)',
    },
    font: {
      display: fontFamily, body: fontFamily, displayWeight: 800, bodyWeight: 400, upper: false,
      emphasis: serifFamily, emphasisWeight: 800, emphasisItalic: true,
    },
    shape: {radius: 28, stroke: 8},
    motion: makeTokens({enter: 0.5, stagger: 0.08}),
  };
};
