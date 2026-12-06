import React from 'react';
import {useFontsLoaded} from '../../fit';
import {fontFamily} from '../../fonts';
import {Footage, FitText, itemTime, itemsAtShape, useKit, useSeconds} from '../../kit';
import {media, num, text, z, type MotionProps} from '../../motion/schema';
import {Calendar, Pop, PostAt, Rise, Stage} from './parts';
import {C, POSE, T, clamp01, poseAt} from './style';

export const OfferSchema = z.object({
  footage: media('Cảnh quay lớp học (nền)'),
  from: num('Bắt đầu từ giây', {min: 0, step: 0.1}),
  photo: media('Ảnh trong bài đăng'),
  post: text('Nội dung bài đăng'),
  month: text('Tháng trên lịch'),
  big: text('Con số lớn'),
  label: text('Nhãn dưới con số'),
  note: text('Dòng ghi chú'),
  ...itemsAtShape,
});

type Props = MotionProps<typeof OfferSchema>;

/** Scene 9: post shrinks to the corner over dark classroom footage; calendar returns, 35% is the hero. Starts POSE.center, ends POSE.corner, footage fades back to paper at the end. */
export const Offer: React.FC<Props> = ({footage, from, photo, post, month, big, label, note, itemTimes, layerSeconds}) => {
  const t = useSeconds();
  const {content} = useKit();
  const loaded = useFontsLoaded();
  if (!loaded) return null;
  const a0 = itemTime(itemTimes, 0, 0.1);
  const a1 = itemTime(itemTimes, 1, 1.5);
  const a2 = itemTime(itemTimes, 2, 2.4);
  const pose = poseAt(t, a0, a0 + 0.7, POSE.center, POSE.corner);
  // footage + scrim fade in with the post move, and back to paper in the last 0.4 s
  const bg = clamp01((t - a0) / 0.5) * (1 - clamp01((t - (layerSeconds - 0.4)) / 0.4));
  const out = 1 - clamp01((t - (layerSeconds - 0.4)) / 0.3);
  const colX = content.x + 360 + 80; // right of the calendar
  const colW = 1560 - colX; // stops left of the corner post (x >= 1591)
  return (
    <Stage>
      <div style={{position: 'absolute', inset: 0, opacity: bg}}>
        <Footage src={footage} from={from} credit="none" />
        <div style={{position: 'absolute', inset: 0, background: C.ink, opacity: 0.75}} />
      </div>
      <div style={{position: 'absolute', left: content.x, top: 475 - 194, opacity: out}}>
        <Pop at={a0 + 0.1}>
          <Calendar month={month} size={360} />
        </Pop>
      </div>
      <div style={{position: 'absolute', left: colX, top: 255, width: colW, fontFamily, color: C.card, opacity: out}}>
        <div style={{height: 270}}>
          <Pop at={a2} from={0.5} style={{transformOrigin: '0 60%'}}>
            <div style={{fontFamily: 'Barlow Condensed', fontWeight: 900, fontSize: 300, lineHeight: 0.9, color: C.sun, whiteSpace: 'nowrap'}}>{big}</div>
          </Pop>
        </div>
        <Rise at={a1} style={{marginTop: 80}}>
          <FitText text={label} width={colW} height={80} max={T.h2.fontSize} weight={800} style={{color: C.card}} />
        </Rise>
        <Rise at={a1 + 0.15} style={{marginTop: 12}}>
          <FitText text={note} width={colW} height={56} max={T.h3.fontSize} weight={800} style={{color: C.card}} />
        </Rise>
      </div>
      <PostAt pose={pose} state={{photo, text: post, likes: 3, msgs: 1}} />
    </Stage>
  );
};
