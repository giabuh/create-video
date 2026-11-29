// style: bespoke per-video scenes on the shared kit; no baked-in gradient, logo plate or CTA card
import React from 'react';
import {AbsoluteFill} from 'remotion';
import {ReelFrame} from '../../components/ReelFrame';
import type {RenderProps} from '../../types';
import {FreeCaptions} from './FreeCaptions';

export const Free: React.FC<RenderProps> = (p) => (
  <ReelFrame
    p={p}
    logo={false}
    captions={(sc) => (
      <FreeCaptions chunks={sc.captions} highlight={sc.highlight} style={p.captions} boxColor={p.brand.colors.background} />
    )}
    empty={() => <AbsoluteFill style={{background: p.brand.colors.background}} />}
  />
);
