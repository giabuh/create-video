import {defineMotion, type MotionDef} from '../../motion/schema';
import {Cases, CasesSchema} from './Cases';
import {KitCases, KitCasesSchema} from './KitCases';

export const MOTION: Record<string, MotionDef> = {
  Cases: defineMotion({
    component: Cases,
    schema: CasesSchema,
    title: 'Mẫu kiểm tra audit',
    description: 'Các trường hợp cố định để kiểm thử bộ đo DOM',
    ownsExit: true,
  }),
  KitCases: defineMotion({
    component: KitCases,
    schema: KitCasesSchema,
    title: 'Mẫu kiểm tra kit',
    description: 'Kiểm thử FitText, Content và Footage có nguồn ảnh',
    ownsExit: true,
  }),
};
