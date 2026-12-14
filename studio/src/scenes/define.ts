// A scene template (studio/src/scenes/<Id>/index.tsx) is a motion component addressed as scene/<Id>.
// Its title and description come from meta.json (filled in by the generated scenes/index.ts).
import type React from 'react';
import {defineMotion, type MotionDef, type MotionProps, type z} from '../motion/schema';

export const defineScene = <S extends z.ZodObject>(def: {
  component: React.ComponentType<MotionProps<S>>; schema: S; ownsExit?: boolean;
}): MotionDef => {
  if (!('layout' in def.schema.shape)) throw new Error('A scene template schema needs layout: choice(...) over the layout ids in its meta.json');
  return defineMotion({...def, title: ''});
};
