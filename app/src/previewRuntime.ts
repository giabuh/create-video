// Keep these together: the Player, Reel and video components must share Remotion contexts.
export {Player} from '@remotion/player';
export {Reel} from '@studio/Reel';
export {loadVideoMotion} from './videoMotion.ts';
import {VIDEO_MOTION} from './videoMotion.ts';
import {MOTION} from '@studio/motion/registry';
import {SCENES} from '@studio/scenes';

// the same lookup as studio's MotionLayer: shared cards, this video's components, scene templates ("scene/<Id>")
export const hasMotion = (name: string): boolean => !!(MOTION[name] ?? VIDEO_MOTION[name] ?? SCENES[name]);
