import {defineMotion, type MotionDef} from '../../motion/schema';
import {Beat, BeatSchema} from './Beat';
import {Class, ClassSchema} from './Class';
import {Cta, CtaSchema} from './Cta';
import {Open, OpenSchema} from './Open';
import {Place, PlaceSchema} from './Place';
import {Steps, StepsSchema} from './Steps';

export const MOTION: Record<string, MotionDef> = {
  Beat: defineMotion({component: Beat, schema: BeatSchema, title: 'Nhịp âm thanh', description: 'Điểm neo phát hiệu ứng âm thanh theo từ nói', ownsExit: true}),
  Open: defineMotion({component: Open, schema: OpenSchema, title: 'Mở đầu Blueprint', description: 'Chữ poster bật theo giọng nói và vòng bút vàng khoanh Facebook', ownsExit: true}),
  Place: defineMotion({component: Place, schema: PlaceSchema, title: 'Địa điểm mở lớp', description: 'Vòng bút vàng trượt từ Facebook sang Bình Dương rồi Người mới', ownsExit: true}),
  Steps: defineMotion({component: Steps, schema: StepsSchema, title: 'Bảng quy trình 4 bước', description: 'Bảng blueprint 4 mục minh họa chọn khách, mẫu quảng cáo, báo cáo, ngân sách', ownsExit: true}),
  Class: defineMotion({component: Class, schema: ClassSchema, title: 'Thực hành tại lớp', description: 'Mở vòng tròn vàng, 3 huy hiệu thực hành sản phẩm cùng giảng viên', ownsExit: true}),
  Cta: defineMotion({component: Cta, schema: CtaSchema, title: 'Kêu gọi gọi hotline', description: 'Biểu tượng điện thoại rung, số hotline xác nhận, địa điểm và logo', ownsExit: true}),
};
