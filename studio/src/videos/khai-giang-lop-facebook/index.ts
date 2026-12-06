import {defineMotion, type MotionDef} from '../../motion/schema';
import {Beat, BeatSchema} from './Beat';
import {Hook, HookSchema} from './Hook';
import {Tangle, TangleSchema} from './Tangle';
import {Tiers, TiersSchema} from './Tiers';
import {NoNeed, NoNeedSchema} from './NoNeed';
import {AiDraft, AiDraftSchema} from './AiDraft';
import {BeforeAfter, BeforeAfterSchema} from './BeforeAfter';
import {Proof, ProofSchema} from './Proof';
import {Offer, OfferSchema} from './Offer';
import {Cta, CtaSchema} from './Cta';

export const MOTION: Record<string, MotionDef> = {
  Beat: defineMotion({component: Beat, schema: BeatSchema, title: 'Nhịp âm thanh', description: 'Điểm neo phát hiệu ứng âm thanh theo từ nói', ownsExit: true}),
  Hook: defineMotion({component: Hook, schema: HookSchema, title: 'Mở đầu bong bóng chat', description: 'Ảnh người thật, câu hiện dần trong bong bóng theo từng từ nói', ownsExit: true}),
  Tangle: defineMotion({component: Tangle, schema: TangleSchema, title: 'Rối rồi gọn', description: 'Các mảnh giao diện rơi vào rồi gọn thành 3 hàng, số lớn đặt tên số tầng', ownsExit: true}),
  Tiers: defineMotion({component: Tiers, schema: TiersSchema, title: 'Các tầng lồng nhau', description: 'Bong bóng lồng nhau, mỗi tầng hiện theo từ nói, tầng cuối có bài đăng nhỏ', ownsExit: true}),
  NoNeed: defineMotion({component: NoNeed, schema: NoNeedSchema, title: 'Nỗi lo và câu trả lời', description: 'Bong bóng nỗi lo bị gạch, bong bóng trả lời hiện ra theo từ nói', ownsExit: true}),
  AiDraft: defineMotion({component: AiDraft, schema: AiDraftSchema, title: 'AI viết nháp', description: 'Bạn nhờ AI, AI gõ bản nháp, bạn sửa vài chữ', ownsExit: true}),
  BeforeAfter: defineMotion({component: BeforeAfter, schema: BeforeAfterSchema, title: 'Bài đăng trước và sau', description: 'Hai bài đăng minh họa cùng một món, khoanh chỗ khác biệt', ownsExit: true}),
  Proof: defineMotion({component: Proof, schema: ProofSchema, title: 'Bằng chứng trên footage', description: 'Nhãn và các bong bóng thông tin trên footage thật', ownsExit: true}),
  Offer: defineMotion({component: Offer, schema: OfferSchema, title: 'Ưu đãi trên footage', description: 'Bong bóng số lớn và thẻ địa điểm trên footage thật', ownsExit: true}),
  Cta: defineMotion({component: Cta, schema: CtaSchema, title: 'Kêu gọi nhắn tin', description: 'Lời mời nhắn tin, số điện thoại là bong bóng chính, địa điểm và logo', ownsExit: true}),
};
