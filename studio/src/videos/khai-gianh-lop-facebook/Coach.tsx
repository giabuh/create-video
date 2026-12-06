import React from 'react';
import {useFontsLoaded} from '../../fit';
import {fontFamily} from '../../fonts';
import {Footage, enterAt, itemTime, itemsAtShape, useKit, useSeconds} from '../../kit';
import {lines, media, num, text, z, type MotionProps} from '../../motion/schema';
import {PostAt, Rise, Stage, Out} from './parts';
import {C, K, POSE, RADIUS, SHADOW, T, poseAt} from './style';

export const CoachSchema = z.object({
  footage: media('Footage giảng viên kèm học viên'),
  from: num('Footage: bắt đầu từ giây', {min: 0, step: 0.1}),
  photo: media('Ảnh trong bài đăng'),
  post: text('Nội dung bài đăng'),
  chips: lines('Hai thẻ thông tin (theo thứ tự lời nói)'),
  ...itemsAtShape,
});

type Props = MotionProps<typeof CoachSchema>;

const FRAME = {x: 96, y: 110, w: 1154, h: 760};

const Icon: React.FC<{i: number}> = ({i}) => (
  <svg width={30} height={30} viewBox="0 0 24 24" fill="none" stroke={C.navy} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
    {i === 0 ? <path d="M12 2l2.6 6.4L21 9l-5 4.4L17.5 20 12 16.6 6.5 20 8 13.4 3 9l6.4-.6z" /> : <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c0-3.6 3-6 6.5-6s6.5 2.4 6.5 6M17 11l2 2 3.5-4" /></>}
  </svg>
);

/** Scene 5: the post docks right while a big footage frame opens left; two chips ride the frame's bottom edge. Ends at POSE.dock. */
export const Coach: React.FC<Props> = ({footage, from, photo, post, chips, itemTimes, layerSeconds}) => {
  const t = useSeconds();
  const {content} = useKit();
  const loaded = useFontsLoaded();
  if (!loaded) return null;
  const times = [itemTime(itemTimes, 0, 1.1), itemTime(itemTimes, 1, 2.4)];
  const open = enterAt(t, 0.05, K, 0.7);
  const pose = poseAt(t, 0, 0.6, POSE.right, POSE.dock);
  const w = FRAME.w * (0.55 + 0.45 * open);
  const push = 1.14 - 0.1 * Math.min(1, t / 3);
  void content;

  return (
    <Stage>
      <Out dur={layerSeconds}>
      <div style={{position: 'absolute', left: FRAME.x, top: FRAME.y, width: FRAME.w, height: FRAME.h, clipPath: `inset(0 ${(1 - w / FRAME.w) * 100}% 0 0 round ${RADIUS}px)`, opacity: Math.min(1, open * 3), boxShadow: SHADOW, borderRadius: RADIUS, overflow: 'hidden', background: C.ink}}>
        <div style={{position: 'absolute', inset: 0, transform: `scale(${push})`, transformOrigin: '45% 55%'}}>
          <Footage src={footage} from={from} focus={[0.5, 0.4]} />
        </div>
      </div>
      <div style={{position: 'absolute', left: FRAME.x + 36, bottom: 1080 - (FRAME.y + FRAME.h) + 30, display: 'flex', gap: 20}}>
        {chips.slice(0, 2).map((c, i) => (
          <Rise key={c} at={times[i]} dy={20}>
            <div style={{display: 'flex', alignItems: 'center', gap: 14, padding: '12px 26px 12px 14px', borderRadius: 999, background: C.card, color: C.ink, fontFamily, boxShadow: SHADOW, ...T.small}}>
              <div style={{width: 42, height: 42, borderRadius: 21, background: i === 1 ? C.sun : 'rgba(30,58,138,.10)', display: 'flex', alignItems: 'center', justifyContent: 'center'}}>
                <Icon i={i} />
              </div>
              {c}
            </div>
          </Rise>
        ))}
      </div>
      </Out>
      <PostAt pose={pose} state={{photo, text: post, likes: 3, msgs: 1}} />
    </Stage>
  );
};
