import {defineMotion, type MotionDef} from '../../motion/schema';
import {Cta, CtaSchema, Help, HelpSchema, Hook, HookSchema, Myth, MythSchema, Offer, OfferSchema, Opening, OpeningSchema, Practice, PracticeSchema, Stakes, StakesSchema, Truth, TruthSchema} from './Scenes';
import {Shot, ShotSchema} from './Shots';
const own = {ownsExit: true};
export const MOTION: Record<string, MotionDef> = {
  Shot: defineMotion({component: Shot, schema: ShotSchema, title: 'Cảnh quay', description: 'Tư liệu sáng toàn khung, cắt thẳng, đẩy máy chậm', ...own}),
  Hook: defineMotion({component: Hook, schema: HookSchema, title: 'Câu hỏi mở đầu', description: 'Chữ poster bật theo giọng, vòng bút vàng khoanh dòng cuối', ...own}),
  Myth: defineMotion({component: Myth, schema: MythSchema, title: 'Hiểu lầm', description: 'Ba bước bậc thang nối mũi tên bút dạ, gạch xóa bước cuối', ...own}),
  Truth: defineMotion({component: Truth, schema: TruthSchema, title: 'Ba câu hỏi', description: 'Huy hiệu AI trên footage, rồi bản vẽ xanh với ba câu hỏi lớn và ô trống', ...own}),
  Stakes: defineMotion({component: Stakes, schema: StakesSchema, title: 'Ba việc quyết định', description: 'Ba ô trống nhỏ góc trên, dòng poster dưới có gạch chân', ...own}),
  Help: defineMotion({component: Help, schema: HelpSchema, title: 'Tên khóa và ba việc', description: 'Tên khóa khoanh AI, rồi ba việc được tích bút vàng theo lời đọc', ...own}),
  Practice: defineMotion({component: Practice, schema: PracticeSchema, title: 'Thực hành kèm 1-1', description: 'Dòng poster dưới, huy hiệu hai người kèm 1-1, học từ đầu', ...own}),
  Opening: defineMotion({component: Opening, schema: OpeningSchema, title: 'Khai giảng tháng 12', description: 'Tháng lớn được khoanh, dòng nhỏ và hai nhãn địa điểm', ...own}),
  Offer: defineMotion({component: Offer, schema: OfferSchema, title: 'Ưu đãi học phí', description: 'Số giảm lớn được khoanh bút vàng', ...own}),
  Cta: defineMotion({component: Cta, schema: CtaSchema, title: 'Số điện thoại Zalo', description: 'Huy hiệu điện thoại rung, số lớn gạch chân, nhãn địa điểm, logo', ...own}),
};
