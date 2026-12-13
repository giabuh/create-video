import React from 'react';
import {AbsoluteFill} from 'remotion';
import {
  Credit,
  FitText,
  Footage,
  enterAt,
  useKit,
  useSeconds,
  itemsAtShape,
  itemTime,
} from '../../kit';
import {media, num, text, z, type MotionProps} from '../../motion/schema';
import {fontFamily} from '../../fonts';
import {C, K} from './style';

export const ShotSchema = z.object({
  src: media('Tư liệu'),
  from: num('Điểm vào'),
  focus: num('Tâm ngang'),
  creditOffset: num('Độ lệch dòng nguồn').default(30),
});
export const Shot: React.FC<MotionProps<typeof ShotSchema>> = ({
  src,
  from,
  focus,
  creditOffset,
  layerSeconds,
}) => {
  const t = useSeconds();
  const {content} = useKit();
  return (
    <AbsoluteFill style={{overflow: 'hidden'}}>
      <AbsoluteFill
        style={{transform: 'scale(' + (1 + (0.075 * t) / layerSeconds) + ')'}}
      >
        <Footage src={src} from={from} focus={[focus, 0.5]} credit="none" />
      </AbsoluteFill>
      <Credit
        src={src}
        style={{
          position: 'absolute',
          left: content.x + 16,
          top: content.y + creditOffset,
          bottom: 'auto',
          zIndex: 4,
        }}
      />
    </AbsoluteFill>
  );
};

export const Schema = z.object({
  step: text('Cảnh'),
  title: text('Dòng chính'),
  detail: text('Điểm nhấn'),
  ...itemsAtShape,
});
export const Campaign: React.FC<MotionProps<typeof Schema>> = ({
  step,
  title,
  detail,
  itemTimes,
}) => {
  const t = useSeconds();
  const {content} = useKit();
  const w = content.w - 48;
  const progress = (i: number) => enterAt(t, itemTime(itemTimes, i, 0), K);
  const active = (i: number) => progress(i) > 0.1;
  const line = (label: string, size: number, color = C.paper, width = w) => (
    <FitText
      text={label}
      width={width}
      height={size * 1.25}
      max={size}
      weight={900}
      style={{color}}
    />
  );
  const band = (label: string, size: number, bg = C.gold) => (
    <div
      style={{
        display: 'inline-block',
        fontFamily,
        padding: '8px 24px',
        background: bg,
        color: C.ink,
        fontWeight: 900,
        fontSize: size,
        lineHeight: 1.25,
        boxShadow: '8px 9px 0 ' + C.ink,
      }}
    >
      {label}
    </div>
  );
  const place = (
    top: number,
    children: React.ReactNode,
    style?: React.CSSProperties,
  ) => (
    <div
      style={{
        position: 'absolute',
        top,
        left: content.x + 24,
        width: w,
        textShadow: '0 4px 22px #07122799',
        ...style,
      }}
    >
      {children}
    </div>
  );
  const paper = {textShadow: 'none'};
  const lift = (i: number) => ({
    transform: 'translateY(' + (1 - progress(i)) * 26 + 'px)',
  });
  const underline = (i: number) => (
    <div
      style={{
        height: 12,
        background: C.gold,
        width: 110 + progress(i) * 270,
        marginTop: 14,
      }}
    />
  );
  const bottom =
    'linear-gradient(transparent 31%,#07122745 44%,#071227d9 67%,#07122766)';
  const dim = 'linear-gradient(#07122755,#071227a8)';
  let overlay: React.ReactNode;
  let background = bottom;
  switch (step) {
    case 'hook':
      overlay = place(
        675,
        <>
          {line(title, 146)}
          {line('học chạy quảng cáo', 82)}
          <div
            style={{
              ...paper,
              marginTop: 42,
              transform:
                'rotate(-3deg) scale(' + (0.91 + 0.09 * progress(1)) + ')',
              transformOrigin: 'left',
            }}
          >
            {band(detail, 116)}
          </div>
        </>,
      );
      break;
    case 'pain':
      overlay = active(1)
        ? place(
            825,
            <>
              {line('Quảng cáo Facebook', 73)}
              {line(detail, 106, C.gold)}
              {underline(2)}
            </>,
          )
        : place(
            1000,
            band(active(0) ? 'Nhận đặt lịch' : 'Bán hàng', 68, C.paper),
            paper,
          );
      break;
    case 'class':
      background = 'linear-gradient(transparent 30%,#071227ed 63%)';
      overlay = place(
        830,
        <>
          {line('QUẢNG CÁO', 62, C.gold)}
          {line('Facebook', 158)}
          <div style={lift(0)}>{line(detail, 84)}</div>
          {underline(1)}
        </>,
      );
      break;
    case 'proof':
      overlay = active(1)
        ? place(
            930,
            <>
              {line('Thực hành ngay', 79)}
              {line(detail, 64, C.gold)}
            </>,
          )
        : place(
            870,
            <div style={{display: 'flex', alignItems: 'center', gap: 32}}>
              <div style={paper}>{band('1-1', 138)}</div>
              <div>
                {line('Giảng viên', 68, C.paper, 450)}
                {line('kèm trực tiếp', 66, C.paper, 450)}
              </div>
            </div>,
          );
      break;
    case 'practice':
      overlay = active(1)
        ? place(
            810,
            <div
              style={{
                background: C.paper,
                borderRadius: 32,
                padding: 38,
                ...paper,
                ...lift(1),
                boxShadow: '0 18px 36px #07122750',
              }}
            >
              {line('Viết với AI', 54, C.blue, w - 76)}
              <div
                style={{
                  borderLeft: '8px solid ' + C.gold,
                  paddingLeft: 22,
                  marginTop: 20,
                }}
              >
                {line('Bạn thích mùi hương nào?', 52, C.ink, w - 110)}
              </div>
              <div
                style={{
                  fontWeight: 700,
                  color: C.blue,
                  fontSize: 36,
                  marginTop: 24,
                }}
              >
                Tin nhắn minh họa
              </div>
            </div>,
            paper,
          )
        : place(
            885,
            <>
              {line('Chọn nhóm', 86)}
              {line('khách phù hợp', 101, C.gold)}
              {underline(0)}
            </>,
          );
      break;
    case 'results': {
      const phase = active(2) ? 2 : active(0) ? 1 : 0;
      overlay = place(
        920,
        <>
          {line([title, 'Chọn ngân sách', detail][phase], 93)}
          <div style={{display: 'flex', gap: 12, marginTop: 24}}>
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                style={{
                  height: 16,
                  flex: 1,
                  background: i <= phase ? C.gold : '#ffffff70',
                }}
              />
            ))}
          </div>
          {phase === 2 && (
            <div style={lift(2)}>
              {line('Điều chỉnh chiến dịch', 51, C.gold)}
            </div>
          )}
        </>,
      );
      break;
    }
    case 'opening':
      background = 'linear-gradient(#07122744,#071227aa 36%,transparent 76%)';
      overlay = place(
        310,
        <>
          {line('KHAI GIẢNG', 64)}
          {line('Tháng 12', 148, C.gold)}
          <div style={{...paper, ...lift(0)}}>{band(detail, 63, C.paper)}</div>
        </>,
      );
      break;
    case 'offer':
      background = dim;
      overlay = place(
        445,
        <>
          {line('Đăng ký trong tháng 12', 69)}
          <div style={{...paper, marginTop: 30}}>{band('GIẢM', 71)}</div>
          <div
            style={{
              transform: 'scale(' + (0.89 + 0.11 * progress(1)) + ')',
              transformOrigin: 'left',
            }}
          >
            {line('35%', 280, C.gold)}
          </div>
          {line(detail, 89)}
        </>,
      );
      break;
    default:
      background = 'linear-gradient(transparent 19%,#0b1530ee 53%,#0b1530 83%)';
      overlay = place(
        755,
        <>
          {line('TIN HỌC SAO VIỆT', 50, C.gold)}
          <div style={{marginTop: 25, ...paper}}>
            {band(title, 71, C.paper)}
          </div>
          <div style={{marginTop: 28}}>{line(detail, 116, C.gold)}</div>
          {underline(0)}
          {line('Tư vấn', 48)}
        </>,
      );
  }
  return (
    <AbsoluteFill>
      <AbsoluteFill style={{background}} />
      {overlay}
    </AbsoluteFill>
  );
};
