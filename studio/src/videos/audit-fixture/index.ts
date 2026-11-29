import {defineMotion, type MotionDef} from '../../motion/schema';
import {Cases, CasesSchema} from './Cases';

export const MOTION: Record<string, MotionDef> = {
  Cases: defineMotion({
    component: Cases,
    schema: CasesSchema,
    title: 'Mẫu kiểm tra audit',
    description: 'Các trường hợp cố định để kiểm thử bộ đo DOM',
    ownsExit: true,
  }),
};
