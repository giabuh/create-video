// Video styles: one token set per style, built from the brand so every style works for any brand.
// storyboard.videoStyle -> render props videoStyle -> StyleProvider (mounted by KitProvider) -> useStyle().
// The list shown to tools and the app is styles.json; every id there has a builder in STYLES.
import React, {createContext, useContext, useMemo} from 'react';
import type {MotionTokens} from '../kit/tokens';
import {BRAND_COLOR_DEFAULTS, type Brand, type FullBrand} from '../types';
import {giay} from './giay';
import {sang} from './sang';

export type VideoStyle = {
  id: string;
  // accent: a light fill (every style keeps it light enough that ink reads on it, so a large accent block is never a dark panel);
  // accentInk: text on an accent fill; accentOnMedia: the emphasis colour for text on footage;
  // scrim: the shadow colour that carries text and thin marks on footage (text and drop shadows only, never a shade or panel)
  color: {ground: string; surface: string; ink: string; inkOnMedia: string; muted: string; accent: string; accentInk: string; accentOnMedia: string; scrim: string};
  // emphasis*: the face of the one emphasised phrase in a line
  font: {display: string; body: string; displayWeight: number; bodyWeight: number; upper: boolean; emphasis: string; emphasisWeight: number; emphasisItalic: boolean};
  shape: {radius: number; stroke: number};
  motion: MotionTokens;
};
export type StyleDef = (brand: FullBrand) => VideoStyle;

export const STYLES: Record<string, StyleDef> = {sang, giay};
/** Style id used when the render props carry no videoStyle (every project made before video styles). */
export const DEFAULT_STYLE = 'sang';

const StyleContext = createContext<VideoStyle | null>(null);

/** `id` absent: the enclosing provider's style (a layer that only overrides brand colours), else DEFAULT_STYLE. */
export const StyleProvider: React.FC<{id?: string; brand: Brand; children: React.ReactNode}> = ({id, brand, children}) => {
  const parent = useContext(StyleContext);
  const key = id ?? parent?.id ?? DEFAULT_STYLE;
  const value = useMemo(() => {
    const make = STYLES[key];
    if (!make) throw new Error(`Unknown video style "${key}" — styles are listed in studio/src/styles/styles.json`);
    return make({...brand, colors: {...BRAND_COLOR_DEFAULTS, ...brand.colors}});
  }, [key, brand]);
  return React.createElement(StyleContext.Provider, {value}, children);
};

export const useStyle = (): VideoStyle => {
  const style = useContext(StyleContext);
  if (!style) throw new Error('useStyle() needs a StyleProvider (KitProvider mounts one)');
  return style;
};
