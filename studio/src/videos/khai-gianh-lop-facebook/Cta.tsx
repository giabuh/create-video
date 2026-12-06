import React from 'react';
import {Img, staticFile} from 'remotion';
import {useFontsLoaded, widthOf} from '../../fit';
import {fontFamily, headingFamily} from '../../fonts';
import {auditRole, FitText, itemTime, itemsAtShape, useKit, useSeconds} from '../../kit';
import {lines, media, text, z, type MotionProps} from '../../motion/schema';
import {Mark, PostAt, Rise, Stage, Pop} from './parts';
import {C, T, POSE, poseAt, useSpringK} from './style';

export const CtaSchema = z.object({
  photo: media('Ảnh trong bài đăng'),
  post: text('Nội dung bài đăng'),
  places: lines('Các địa điểm lớp học'),
  ask: text('Dòng kêu gọi nhắn tin'),
  channel: text('Kênh liên hệ (nhãn nhỏ)'),
  phone: text('Số điện thoại (chữ chính)'),
  button: text('Chữ trên nút'),
  ...itemsAtShape,
});

type Props = MotionProps<typeof CtaSchema>;

const Pin: React.FC = () => (
  <svg width={30} height={30} viewBox="0 0 24 24">
    <path d="M12 2C8.1 2 5 5.1 5 9c0 5.2 7 13 7 13s7-7.8 7-13c0-3.9-3.1-7-7-7zm0 9.5A2.5 2.5 0 1 1 12 6.5a2.5 2.5 0 0 1 0 5z" fill="currentColor" />
  </svg>
);

const btnStyle: React.CSSProperties = {padding: '12px 30px', borderRadius: 999, background: C.sun, color: C.ink, fontSize: 32, fontWeight: 800, fontFamily};

/** Scene 9: post flies in from the corner; its message chip turns into the yellow CTA button; the phone number is the hero. Holds. */
export const Cta: React.FC<Props> = ({photo, post, brand, places, ask, channel, phone, button, itemTimes}) => {
  const t = useSeconds();
  const {content} = useKit();
  const loaded = useFontsLoaded();
  const a0 = itemTime(itemTimes, 0, 0.8);
  const a1 = itemTime(itemTimes, 1, 1.8);
  const a2 = itemTime(itemTimes, 2, 3);
  const pop = useSpringK(t, a1);
  if (!loaded) return null;
  const pose = poseAt(t, 0, 0.7, POSE.corner, POSE.right);
  const colW = 1080 - content.x;
  const logo = brand.logo;
  const size = Math.floor(Math.min(190, (colW * 100) / widthOf(phone, 100, 900, headingFamily)));
  const isCta = t >= a1;
  const since = t - a1 - 0.5;
  const ring = isCta && since > 0 ? (since % 1.2) / 1.2 : -1;

  const over = isCta ? (
    <div style={{position: 'absolute', right: 32, bottom: 24, transform: `scale(${1 + 0.3 * (1 - pop)})`, transformOrigin: '100% 50%'}}>
      {ring >= 0 ? <div style={{position: 'absolute', inset: 0, borderRadius: 999, border: `4px solid ${C.sun}`, opacity: 0.7 * (1 - ring), transform: `scale(${1 + 0.45 * ring})`}} /> : null}
      <div style={btnStyle}>{button}</div>
    </div>
  ) : null;

  return (
    <Stage>
      <PostAt pose={pose} state={{photo, text: post, likes: 3, msgs: 1, cta: isCta ? button : undefined, over}} />
      <div style={{position: 'absolute', left: content.x, top: logo ? 96 : 150, width: colW}}>
        {logo ? (
          <Rise at={0.2} style={{marginBottom: 32}}>
            <Img {...auditRole('logo')} src={staticFile(logo)} style={{height: 120, width: 'auto', display: 'block'}} />
          </Rise>
        ) : null}
        <Rise at={a0} style={{display: 'flex', gap: 16}}>
          {places.map((p) => (
            <div key={p} style={{display: 'flex', alignItems: 'center', gap: 10, padding: '10px 26px', borderRadius: 999, background: C.card, border: `1.5px solid ${C.line}`, color: C.ink, ...T.small, fontSize: 32}}>
              <span style={{color: C.navy, display: 'flex'}}><Pin /></span>
              {p}
            </div>
          ))}
        </Rise>
        <Rise at={a0 + 0.3} style={{marginTop: 36}}>
          <FitText text={ask} width={colW} height={90} max={T.h2.fontSize} weight={800} lineHeight={1.08} wrap={false} style={{color: C.ink}} />
        </Rise>
        <Pop at={a2} style={{marginTop: 56, transformOrigin: '0 50%'}}>
          <div style={{display: 'inline-block', padding: '8px 26px', borderRadius: 999, background: C.navy, color: C.card, ...T.small, fontSize: 32}}>{channel}</div>
          <div {...auditRole('cta')} style={{marginTop: 14, fontFamily: headingFamily, fontWeight: 900, fontSize: size, lineHeight: 1, color: C.ink, whiteSpace: 'nowrap'}}>
            <Mark at={a2 + 0.25}>
              {phone}
            </Mark>
          </div>
        </Pop>
      </div>
    </Stage>
  );
};
