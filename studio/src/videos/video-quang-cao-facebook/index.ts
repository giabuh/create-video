import {defineMotion, type MotionDef} from '../../motion/schema';
import {Campaign, Schema, Shot, ShotSchema} from './Campaign';
export const MOTION: Record<string, MotionDef> = {
  Shot: defineMotion({
    component: Shot,
    schema: ShotSchema,
    title: 'Cảnh quay',
    description: 'Tư liệu toàn khung theo nhịp đọc',
    ownsExit: true,
  }),
  Campaign: defineMotion({
    component: Campaign,
    schema: Schema,
    title: 'Từ ảnh đến quảng cáo',
    description: 'Bản nháp theo sát sản phẩm',
    ownsExit: true,
  }),
};
