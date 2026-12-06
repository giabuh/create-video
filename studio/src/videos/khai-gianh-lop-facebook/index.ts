import {defineMotion, type MotionDef} from '../../motion/schema';
import {Beat, BeatSchema} from './Beat';
import {Feed, FeedSchema} from './Feed';
import {Hook, HookSchema} from './Hook';
import {Ring, RingSchema} from './Ring';
import {Breakout, BreakoutSchema} from './Breakout';
import {Beginner, BeginnerSchema} from './Beginner';
import {Roadmap, RoadmapSchema} from './Roadmap';
import {AiWrite, AiWriteSchema} from './AiWrite';
import {Coach, CoachSchema} from './Coach';
import {Mastered, MasteredSchema} from './Mastered';
import {Offer, OfferSchema} from './Offer';
import {Cta, CtaSchema} from './Cta';

export const MOTION: Record<string, MotionDef> = {
  Beat: defineMotion({component: Beat, schema: BeatSchema, title: 'Nhịp âm thanh', description: 'Điểm neo phát hiệu ứng âm thanh theo từ nói', ownsExit: true}),
  Feed: defineMotion({component: Feed, schema: FeedSchema, title: 'Đăng bài mỗi ngày', description: 'Lịch hóa bài đăng, bài cũ chồng phía sau, chip 0 tin nhắn', ownsExit: true}),
  Hook: defineMotion({component: Hook, schema: HookSchema, title: 'Mở đầu khai giảng', description: 'Footage lớp thật, tiêu đề hiện theo lời, lịch lật tới tháng 12', ownsExit: true}),
  Ring: defineMotion({component: Ring, schema: RingSchema, title: 'Vòng bạn bè', description: 'Lùi máy: bài đăng giữa vòng bạn bè, người mua mờ bên ngoài', ownsExit: true}),
  Breakout: defineMotion({component: Breakout, schema: BreakoutSchema, title: 'Phá vòng bạn bè', description: 'Bài đăng bay ra tới người mua, có tin nhắn mới', ownsExit: true}),
  Beginner: defineMotion({component: Beginner, schema: BeginnerSchema, title: 'Người mới học được', description: 'Khung footage lớp thật, chữ Từ số 0, bài đăng neo bên phải', ownsExit: true}),
  Roadmap: defineMotion({component: Roadmap, schema: RoadmapSchema, title: 'Lộ trình 4 bước', description: 'Thanh dọc 4 bước sáng theo lời, bài đăng bên phải', ownsExit: true}),
  AiWrite: defineMotion({component: AiWrite, schema: AiWriteSchema, title: 'AI viết bài', description: 'Trợ lý AI gõ bản nháp rồi đưa vào bài đăng', ownsExit: true}),
  Coach: defineMotion({component: Coach, schema: CoachSchema, title: 'Kèm 1-1', description: 'Khung footage giảng viên kèm học viên, hai thẻ thông tin', ownsExit: true}),
  Mastered: defineMotion({component: Mastered, schema: MasteredSchema, title: 'Học đến khi thành thạo', description: 'Con dấu Thành thạo đóng lên bài đăng, thẻ hỗ trợ sau khóa', ownsExit: true}),
  Offer: defineMotion({component: Offer, schema: OfferSchema, title: 'Ưu đãi tháng 12', description: 'Lịch 12 quay lại, 35% trên footage lớp học', ownsExit: true}),
  Cta: defineMotion({component: Cta, schema: CtaSchema, title: 'Kêu gọi nhắn tin', description: 'Chip tin nhắn thành nút Nhắn tin, số Zalo là nhân vật chính', ownsExit: true}),
};
