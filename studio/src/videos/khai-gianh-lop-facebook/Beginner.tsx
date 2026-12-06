import React from 'react';
import {useFontsLoaded} from '../../fit';
import {fontFamily} from '../../fonts';
import {Footage, enterAt, itemTime, itemsAtShape, useSeconds} from '../../kit';
import {media, text, z, type MotionProps} from '../../motion/schema';
import {PostAt, Stage, Out} from './parts';
import {C, K, RADIUS, T, clamp01, poseAt, POSE, useSpringK} from './style';

export const BeginnerSchema = z.object({
  footage: media('Footage lớp học'),
  from: z.number().describe('Giây bắt đầu trong footage').default(0),
  photo: media('Ảnh trong bài đăng'),
  post: text('Nội dung bài đăng'),
  eyebrow: text('Dòng nhỏ trên số lớn'),
  big: text('Dòng số lớn (ví dụ: Từ số 0)'),
  ...itemsAtShape,
});

type Props = MotionProps<typeof BeginnerSchema>;

const FRAME = {x: 96, y: 60, w: 1154, h: 830};

/** Scene 5: the post docks right while a big footage frame wipes open on the left; "Từ số 0" springs over it. Starts POSE.crowd, ends POSE.dock. */
export const Beginner: React.FC<Props> = ({footage, from, photo, post, eyebrow, big, itemTimes, layerSeconds}) => {
  const t = useSeconds();
  const loaded = useFontsLoaded();
  const a0 = itemTime(itemTimes, 0, 0.3);
  const a1 = itemTime(itemTimes, 1, 1.2);
  const a2 = itemTime(itemTimes, 2, 2.0);
  const sBig = useSpringK(t, a2);
  if (!loaded) return null;
  const pose = poseAt(t, 0, 0.6, POSE.crowd, POSE.dock);
  const wipe = K.ease(clamp01(t / 0.6));
  const p0 = enterAt(t, a0, K);
  const p1 = enterAt(t, a1, K);
  // the last word of the line (the "0") is the sun-coloured numeral, popped on "không"
  const words = big.trim().split(/\s+/);
  const last = words.pop() ?? '';
  const head = words.join(' ');

  return (
    <Stage>
      <Out dur={layerSeconds}>
      <div
        style={{
          position: 'absolute', left: FRAME.x, top: FRAME.y, width: FRAME.w, height: FRAME.h,
          borderRadius: RADIUS, overflow: 'hidden', background: C.ink,
          clipPath: `inset(0 ${(1 - wipe) * 100}% 0 0 round ${RADIUS}px)`,
        }}
      >
        <div style={{position: 'absolute', inset: 0, transform: `scale(${1.12 - 0.12 * wipe})`, transformOrigin: '30% 50%'}}>
          <Footage src={footage} from={from} focus={[0.55, 0.4]} />
        </div>
        {/* local scrim for the text, bottom-left only */}
        <div style={{position: 'absolute', inset: 0, background: 'radial-gradient(ellipse 820px 440px at 0% 100%, rgba(11,21,48,.9) 35%, rgba(11,21,48,0) 100%)'}} />
        <div style={{position: 'absolute', left: 48, bottom: 44, width: 680}}>
          <div style={{opacity: p0, transform: `translateY(${(1 - p0) * 20}px)`, display: 'inline-block'}}>
            <div style={{...T.eyebrow, fontFamily, color: C.ink, background: C.sun, padding: '10px 22px', borderRadius: 999}}>{eyebrow}</div>
          </div>
          <div style={{display: 'flex', alignItems: 'baseline', gap: 28, marginTop: 36, lineHeight: 0.9}}>
            {t >= a1 ? (
              <div style={{opacity: p1, transform: `translateY(${(1 - p1) * 24}px)`, fontFamily: 'Barlow Condensed', fontWeight: 900, fontSize: 170, color: C.card}}>{head}</div>
            ) : null}
            {t >= a2 ? (
              <div style={{opacity: clamp01(sBig * 3), transform: `scale(${0.7 + 0.3 * sBig})`, transformOrigin: '0 80%', fontFamily: 'Barlow Condensed', fontWeight: 900, fontSize: 190, color: C.sun}}>{last}</div>
            ) : null}
          </div>
        </div>
      </div>
      </Out>
      <PostAt pose={pose} state={{photo, text: post, likes: 3, msgs: 1}} />
    </Stage>
  );
};
