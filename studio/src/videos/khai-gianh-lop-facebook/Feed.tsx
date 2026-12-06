import React from 'react';
import {useFontsLoaded} from '../../fit';
import {fontFamily} from '../../fonts';
import {FitText, enterAt, itemTime, itemsAtShape, useKit, useSeconds} from '../../kit';
import {lines, media, text, z, type MotionProps} from '../../motion/schema';
import {Calendar, Eyebrow, Out, PostAt, Rise, Stage} from './parts';
import {C, K, POSE, POST_H, POST_W, T, clamp01, poseAt} from './style';

export const FeedSchema = z.object({
  photo: media('Ảnh trong bài đăng'),
  post: text('Nội dung bài đăng'),
  days: lines('Các bài đã đăng (mỗi dòng một bài phía sau; dòng cuối = nhãn bài hôm nay)'),
  eyebrow: text('Dòng nhỏ phía trên'),
  title: text('Tiêu đề'),
  zero: text('Dòng nỗi đau (hiện cùng số 0)'),
  ...itemsAtShape,
});

type Props = MotionProps<typeof FeedSchema>;

/** Scene 2: the hook's calendar turns into today's post; older posts stack behind it, the message chip stays at 0. Ends at POSE.right. */
export const Feed: React.FC<Props> = ({photo, post, days, eyebrow, title, zero, itemTimes, layerSeconds}) => {
  const t = useSeconds();
  const {content} = useKit();
  const loaded = useFontsLoaded();
  if (!loaded) return null;
  const a0 = itemTime(itemTimes, 0, 0.2);
  const a1 = itemTime(itemTimes, 1, 0.9);
  const a2 = itemTime(itemTimes, 2, 2.2);
  const morph = enterAt(t, 0, K, 0.5); // calendar -> post
  const pose = poseAt(t, a0, a0 + 0.7, POSE.center, POSE.right);
  const colW = 1430 - POST_W / 2 - 80 - content.x; // left column up to the post stack
  const older = days.slice(0, -1);

  return (
    <Stage>
      <Out dur={layerSeconds}>
      {/* older posts fanned behind like a stack of days */}
      {older.map((d, i) => {
        const k = older.length - i; // farthest first
        const p = enterAt(t, a1 + i * K.stagger * 2, K);
        return (
          <div key={d} style={{position: 'absolute', left: pose.x - POST_W / 2, top: pose.y - POST_H / 2, width: POST_W, height: POST_H, opacity: p * (1 - k * 0.12), transform: `scale(${pose.s}) rotate(${-4.5 * k * p}deg) translateX(${-26 * k * p}px)`, transformOrigin: '50% 100%'}}>
            <div style={{width: '100%', height: '100%', borderRadius: 28, background: C.card, border: `1.5px solid ${C.line}`, boxShadow: '0 12px 30px -14px rgba(11,21,48,.25)'}} />
          </div>
        );
      })}
      </Out>
      <PostAt pose={pose} state={{photo, text: post, likes: 3, msgs: 0}} opacity={morph} />
      <Out dur={layerSeconds}>
      {/* today tag on the front post */}
      <div style={{position: 'absolute', left: pose.x + POST_W / 2 - 200, top: pose.y - POST_H / 2 - 22, opacity: enterAt(t, a1 + older.length * K.stagger * 2, K)}}>
        <div style={{padding: '6px 16px', borderRadius: 999, background: C.sun, color: C.ink, fontFamily, ...T.small}}>{days[days.length - 1]}</div>
      </div>
      {/* calendar handoff from the hook */}
      {morph < 1 ? (
        <div style={{position: 'absolute', left: 960 - 180, top: 475 - 194, opacity: 1 - morph, transform: `scale(${1 - 0.2 * morph})`}}>
          <Calendar month="12" size={360} />
        </div>
      ) : null}
      {/* left column */}
      <div style={{position: 'absolute', left: content.x, top: content.y + 250, width: colW}}>
        <Rise at={a0 + 0.2}>
          <Eyebrow text={eyebrow} />
        </Rise>
        <Rise at={a0 + 0.3} style={{marginTop: 18}}>
          <FitText text={title} width={colW} height={230} max={T.h1.fontSize} weight={800} lineHeight={1.02} style={{color: C.ink, letterSpacing: '-0.02em'}} />
        </Rise>
        <Rise at={a2} style={{marginTop: 40, display: 'flex', alignItems: 'center', gap: 28}}>
          <div style={{width: 176, height: 176, borderRadius: 44, background: C.no, color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 'none', boxShadow: '0 18px 40px -14px rgba(229,72,77,.6)', fontFamily: 'Barlow Condensed', fontWeight: 900, fontSize: 120, lineHeight: 1, transform: `scale(${1 + 0.12 * Math.sin(clamp01((t - a2) / 0.6) * Math.PI)})`}}>0</div>
          <FitText text={zero} width={colW - 220} height={176} max={T.h1.fontSize} weight={800} lineHeight={1.1} style={{color: C.ink}} />
        </Rise>
      </div>
      </Out>
    </Stage>
  );
};
