import {defineMotion, type MotionDef} from '../../motion/schema';
import {AdMock, AdMockSchema} from './AdMock';
import {Beat, BeatSchema} from './Beat';
import {Checklist, ChecklistSchema} from './Checklist';
import {Cta, CtaSchema} from './Cta';
import {Hook, HookSchema} from './Hook';
import {Lock, LockSchema} from './Lock';
import {Pair, PairSchema} from './Pair';
import {Showcase, ShowcaseSchema} from './Showcase';

export const MOTION: Record<string, MotionDef> = {
  Hook: defineMotion({
    title: 'Mở đầu (bị từ chối)',
    description: 'Khung ảnh người chạy quảng cáo căng thẳng, bảng chữ Bị từ chối và dấu X đỏ',
    schema: HookSchema,
    component: Hook,
    ownsExit: true,
  }),
  Checklist: defineMotion({
    title: 'Danh sách 3 lỗi',
    description: 'Mở 3 ô đánh số ở đầu video và đóng dấu tick xanh tổng kết ở cuối',
    schema: ChecklistSchema,
    component: Checklist,
    ownsExit: true,
  }),
  AdMock: defineMotion({
    title: 'Mẫu quảng cáo lỗi 1',
    description: 'Gạch bỏ câu hỏi đặc điểm cá nhân và thay bằng mô tả sản phẩm',
    schema: AdMockSchema,
    component: AdMock,
    ownsExit: true,
  }),
  Pair: defineMotion({
    title: 'So sánh trước/sau lỗi 2',
    description: 'Cặp ảnh Trước/Sau bị gạch chéo đỏ với hai thẻ giảm cân, trị nhăn',
    schema: PairSchema,
    component: Pair,
    ownsExit: true,
  }),
  Showcase: defineMotion({
    title: 'Ảnh sản phẩm có ghi nguồn',
    description: 'Hiển thị ảnh web qua Footage kèm ghi nguồn tự động và huy hiệu tick xanh',
    schema: ShowcaseSchema,
    component: Showcase,
    ownsExit: true,
  }),
  Lock: defineMotion({
    title: 'Khóa bản quyền lỗi 3',
    description: 'Biểu tượng logo và nốt nhạc bị khóa đỏ vì dùng của người khác',
    schema: LockSchema,
    component: Lock,
    ownsExit: true,
  }),
  Cta: defineMotion({
    title: 'Kêu gọi hành động cuối video',
    description: 'Tên trung tâm, huy hiệu điện thoại rung và số hotline đã xác nhận trên nền lớp học',
    schema: CtaSchema,
    component: Cta,
    ownsExit: true,
  }),
  Beat: defineMotion({
    title: 'Điểm đánh nhịp âm thanh',
    description: 'Điểm neo âm thanh hiệu ứng theo đúng từ đọc',
    schema: BeatSchema,
    component: Beat,
    ownsExit: true,
  }),
};
