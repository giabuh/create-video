// Keep these together: the Player, Reel and video components must share Remotion contexts.
export {Player} from '@remotion/player';
export {Reel} from '@studio/Reel';
export {loadVideoMotion} from './videoMotion.ts';
import {VIDEO_MOTION} from './videoMotion.ts';
import {MOTION} from '@studio/motion/registry';

export const hasMotion = (name: string): boolean => !!(MOTION[name] ?? VIDEO_MOTION[name]);
