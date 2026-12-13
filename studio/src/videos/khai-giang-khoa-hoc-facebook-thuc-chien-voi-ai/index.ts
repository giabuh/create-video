import {defineMotion, type MotionDef} from '../../motion/schema';
import {Hook, HookSchema} from './Hook';
import {Cta, CtaSchema, Help, HelpSchema, Myth, MythSchema, Offer, OfferSchema, Opening, OpeningSchema, Practice, PracticeSchema, Stakes, StakesSchema, Truth, TruthSchema} from './Scenes';
import {Frame, FrameSchema, Shot, ShotSchema} from './Shots';
const own = {ownsExit: true};
export const MOTION: Record<string, MotionDef> = {
  Shot: defineMotion({component: Shot, schema: ShotSchema, title: 'Cảnh quay', description: 'Tư liệu toàn khung, làm mờ nhẹ', ...own}),
  Frame: defineMotion({component: Frame, schema: FrameSchema, title: 'Cảnh quay trong khung', description: 'Tư liệu ngang đặt trong khung bo góc', ...own}),
  Hook: defineMotion({component: Hook, schema: HookSchema, title: 'Hỏi AI, bài nháp bật lên', description: 'Ô chat AI gõ câu hỏi rồi bài quảng cáo nháp hiện ra', ...own}),
  Myth: defineMotion({component: Myth, schema: MythSchema, title: 'Bấm quảng cáo, tin nhắn dừng', description: 'Bài nháp, nút Quảng cáo bài viết được bấm, bong bóng tin nhắn dừng lại', ...own}),
  Truth: defineMotion({component: Truth, schema: TruthSchema, title: 'Ba ô trống bật ra', description: 'Ba ô nhập liệu trống bật ra theo lời đọc', ...own}),
  Stakes: defineMotion({component: Stakes, schema: StakesSchema, title: 'Ba ô cùng sáng', description: 'Dòng chính và ba ô sáng lên cùng lúc', ...own}),
  Help: defineMotion({component: Help, schema: HelpSchema, title: 'AI viết, bạn điền', description: 'Ba ô được điền dần theo lời đọc', ...own}),
  Practice: defineMotion({component: Practice, schema: PracticeSchema, title: 'Ảnh đổi thành sản phẩm của bạn', description: 'Ảnh trong bài đổi sang sản phẩm của học viên', ...own}),
  Opening: defineMotion({component: Opening, schema: OpeningSchema, title: 'Bài thành thẻ khai giảng', description: 'Bài quảng cáo lật thành thẻ khai giảng', ...own}),
  Offer: defineMotion({component: Offer, schema: OfferSchema, title: 'Con dấu ưu đãi', description: 'Con dấu đóng lên thẻ khai giảng', ...own}),
  Cta: defineMotion({component: Cta, schema: CtaSchema, title: 'Nút Zalo và số điện thoại', description: 'Cảnh cuối nền xanh đậm', ...own}),
};
