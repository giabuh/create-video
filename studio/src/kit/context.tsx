import React, {createContext, useContext, useMemo} from 'react';
import {StyleProvider} from '../styles';
import type {MediaMeta, RenderProps} from '../types';

export type Rect = {x: number; y: number; w: number; h: number};
export type Kit = {
  safe: Rect;
  content: Rect;
  short: number;
  floor: number;
  mediaMeta: Record<string, MediaMeta>;
};

const KitContext = createContext<Kit | null>(null);

export const KitProvider: React.FC<{p: RenderProps; children: React.ReactNode}> = ({p, children}) => {
  const value = useMemo<Kit | null>(() => {
    if (!p.safe) return null;
    const x = p.safe.left * p.width;
    const y = p.safe.top * p.height;
    const w = p.width * (1 - p.safe.left - p.safe.right);
    const h = p.height * (1 - p.safe.top - p.safe.bottom);
    const band = (p.captionBand ?? 0.12) * p.height;
    const short = Math.min(p.width, p.height);
    return {
      safe: {x, y, w, h},
      content: {x, y, w, h: Math.max(0, h - band)},
      short,
      floor: 0.026 * short,
      mediaMeta: p.mediaMeta ?? {},
    };
  }, [p.safe, p.width, p.height, p.captionBand, p.mediaMeta]);

  // every template and the gallery Sample render inside KitProvider: the video style rides along
  return <KitContext.Provider value={value}><StyleProvider id={p.videoStyle} brand={p.brand}>{children}</StyleProvider></KitContext.Provider>;
};

export const useKit = (): Kit => {
  const kit = useContext(KitContext);
  if (!kit) throw new Error('render props have no "safe": run tools/prepare.py again');
  return kit;
};
