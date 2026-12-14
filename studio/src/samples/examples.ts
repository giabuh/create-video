// Vietnamese example props for the effects gallery (tools/samples.mjs). One entry per shared card in motion-meta.json.
import type {MediaMeta} from '../types';

export const EXAMPLES: Record<string, Record<string, unknown>> = {
  Text: {text: 'Học tin học cấp tốc', size: 110, background: '#1E3A8A', reveal: 'words'},
  KineticText: {lines: ['Học thật', 'Làm thật', 'Có việc thật'], size: 130},
  CountUp: {from: 0, to: 95, decimals: 0, label: 'Học viên hài lòng', suffix: '%'},
  Checklist: {title: 'Bạn nhận được', items: ['Học thực hành 100%', 'Giáo viên kèm sát', 'Cấp chứng chỉ'], size: 64},
  PriceTag: {price: '1.990.000đ', old: '2.500.000đ', note: 'Học phí trọn khóa', variant: 'slam'},
  OfferCard: {label: 'ƯU ĐÃI HỌC PHÍ', title: 'Giảm ngay khi đăng ký sớm', highlight: 'đăng ký sớm', stampTop: 'GIẢM', stampMain: '35%', stampBottom: 'ĐĂNG KÝ NGAY'},
  DateBadge: {label: 'Khai giảng', date: '15/12', sub: 'Lớp tối 2-4-6'},
  LowerThird: {title: 'Cô Lan Anh', subtitle: 'Giáo viên tin học văn phòng'},
  Annotate: {kind: 'circle', text: 'Miễn phí', size: 140},
  Picture: {src: '15-hoc-ve-autocad-tai-tphcm.jpg', fit: 'cover', radius: 40, border: '#FFD400'},
  ProgressBar: {},
  Ribbon: {title: 'Học xong đi làm ngay', sub: 'Cam kết hỗ trợ việc làm'},
  TwoTier: {top: 'KHÓA HỌC EXCEL', bottom: 'TỪ CƠ BẢN ĐẾN NÂNG CAO'},
  TitleCard: {kicker: 'KHAI GIẢNG', title: 'Tin học văn phòng cấp tốc'},
  PinLabel: {text: 'Tại Bắc Từ Liêm'},
  GlossyPill: {title: 'Đăng ký hôm nay', sub: 'Nhận ngay học bổng', sticker: '📢'},
  Callout: {title: 'Đăng Ký', sub1: 'Chỉ còn 10 suất', sub2: 'Liên hệ ngay'},
  GiantText: {giant: 'MIỄN PHÍ', caption: 'Học thử buổi đầu'},
  Stamp: {shape: 'round', top: 'GIẢM', main: '35%', bottom: 'HÔM NAY'},
  BarChart: {title: 'Học viên có việc sau khóa', bars: ['Tin học | 92', 'AutoCAD | 85', 'Kế toán | 78'], unit: '%', source: 'Số liệu minh họa'},
  LineChart: {title: 'Số học viên theo tháng', labels: ['T1', 'T2', 'T3', 'T4'], series: ['Học viên | 20, 45, 70, 120'], source: 'Số liệu minh họa'},
  Headline: {kicker: 'GIÁO DỤC', headline: 'Học thực hành giúp nhớ lâu hơn nhiều lần', mark: ['nhớ lâu hơn'], source: 'Minh họa'},
  MaxKinetic: {text: 'HỌC LÀ LÀM ĐƯỢC', variant: 'slam'},
  MaxOffer: {part: 'card', label: 'ƯU ĐÃI HỌC PHÍ', title: 'Giảm ngay khi đăng ký', highlight: 'đăng ký'},
  FeedPhone: {mode: 'scroll', page: 'Trung tâm Tin học Sao Việt', postText: 'Khai giảng lớp Excel cấp tốc, đăng ký ngay!', image: '15-hoc-ve-autocad-tai-tphcm.jpg'},
  MaxPhone: {groups: ['0876', '123', '456']},
  MaxSteps: {title: 'Cách đăng ký', items: ['Nhắn tin cho trung tâm', 'Chọn lớp phù hợp', 'Đến học thử'], size: 60},
};

// Kit components in the gallery (group "kit"): their props and the mediaMeta the sample gives the library photo.
export const KIT_EXAMPLES: Record<string, {props: Record<string, unknown>; meta: MediaMeta}> = {
  SourceShot: {
    props: {src: '15-hoc-ve-autocad-tai-tphcm.jpg', delay: 0.4},
    meta: {type: 'image', width: 1280, height: 960, author: 'Báo minh họa', license: 'Quotation', sourceUrl: 'https://example.org/bai',
      sourceId: 'bao-minh-hoa-00000000', quoteRects: [[0.08, 0.3, 0.84, 0.09], [0.08, 0.42, 0.55, 0.09]]},
  },
};
