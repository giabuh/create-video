import type React from 'react';
import {z, type MotionProps} from '../../motion/schema';

export const BeatSchema = z.object({});

/** Silent visual placeholder so SFX beats can be anchored to spoken words in storyboard.json. */
export const Beat: React.FC<MotionProps<typeof BeatSchema>> = () => null;
