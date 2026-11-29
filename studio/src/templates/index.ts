// template name (storyboard "template") -> component; one folder per template
import type React from 'react';
import type {RenderProps} from '../types';
import {FastCut} from './fast-cut/FastCut';
import {Slideshow} from './slideshow/Slideshow';
import {SplitCompare} from './split-compare/SplitCompare';
import {Max} from './max/Max';
import {Story} from './story/Story';
import {Explainer} from './explainer/Explainer';
import {Free} from './free/Free';
import {Testimonial} from './testimonial/Testimonial';

export const TEMPLATES: Record<string, React.FC<RenderProps>> = {
  'fast-cut': FastCut, free: Free, testimonial: Testimonial, 'split-compare': SplitCompare, slideshow: Slideshow, story: Story, max: Max, explainer: Explainer,
};
