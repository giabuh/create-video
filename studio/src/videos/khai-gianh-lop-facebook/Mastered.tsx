import React from 'react';
import {spring, useVideoConfig} from 'remotion';
import {useFontsLoaded} from '../../fit';
import {fontFamily} from '../../fonts';
import {FitText, itemTime, itemsAtShape, useSeconds} from '../../kit';
import {media, text, z, type MotionProps} from '../../motion/schema';
import {Card, PostAt, Rise, Stage} from './parts';
import {C, POSE, T, clamp01, poseAt} from './style';

export const MasteredSchema = z.object({
  photo: media('Ảnh trong bài đăng'),
  post: text('Nội dung bài đăng'),
  stamp: text('Chữ trên con dấu'),
  note: text('Thẻ hỗ trợ'),
  ...itemsAtShape,
});

type Props = MotionProps<typeof MasteredSchema>;

/** Scene 6: the post docks to the centre, a rubber stamp slams on it, a support card rises beside it. Starts POSE.dock, ends POSE.center. */
export const Mastered: React.FC<Props> = ({photo, post, stamp, note, itemTimes, layerSeconds}) => {
  const t = useSeconds();
  const {fps} = useVideoConfig();
  const loaded = useFontsLoaded();
  if (!loaded) return null;
  const a0 = itemTime(itemTimes, 0, 1.0);
  const a1 = itemTime(itemTimes, 1, 2.0);
  const pose = poseAt(t, 0, 0.6, POSE.dock, POSE.center);
  // slam: scale 1.6 -> 1 with a springy overshoot, then a tiny decaying shake of the post
  const hit = spring({frame: Math.max(0, Math.round((t - a0) * fps)), fps, config: {damping: 9, stiffness: 260, mass: 0.7}});
  const dt = Math.max(0, t - a0 - 0.12);
  const shake = t > a0 + 0.12 ? Math.sin(dt * 70) * 7 * Math.exp(-dt * 11) : 0;
  const out = 1 - clamp01((t - (layerSeconds - 0.3)) / 0.3);
  const stampEl =
    t >= a0 ? (
      <div style={{position: 'absolute', left: 36, right: 36, top: 392, display: 'flex', justifyContent: 'center', opacity: clamp01(hit * 4) * out, transform: `rotate(-8deg) scale(${1.6 - 0.6 * hit})`}}>
        <div style={{border: `6px solid ${C.navy}`, borderRadius: 18, padding: 7, background: 'rgba(255,255,255,.88)'}}>
          <div style={{border: `3px solid ${C.navy}`, borderRadius: 10, padding: '10px 22px', color: C.navy}}>
            <div style={{...T.h3, fontSize: 46, whiteSpace: 'nowrap', letterSpacing: '0.04em', fontFamily}}>{stamp.toUpperCase()}</div>
          </div>
        </div>
      </div>
    ) : null;

  return (
    <Stage>
      <PostAt pose={{...pose, x: pose.x + shake, y: pose.y + shake * 0.4}} state={{photo, text: post, likes: 3, msgs: 1, over: stampEl}} />
      <Rise at={a1} dy={40} style={{position: 'absolute', left: 1300, top: 475 - 130, width: 524}}>
        <Card style={{opacity: out, height: 260, padding: 36, display: 'flex', alignItems: 'center', gap: 28}}>
          <div style={{flex: 'none', width: 84, height: 84, borderRadius: 42, background: C.sun, display: 'flex', alignItems: 'center', justifyContent: 'center'}}>
            <svg width={46} height={46} viewBox="0 0 24 24" fill="none" stroke={C.ink} strokeWidth={3.2} strokeLinecap="round" strokeLinejoin="round">
              <path d="M4 12.5l5 5L20 6.5" />
            </svg>
          </div>
          <div style={{fontFamily}}>
            <FitText text={note} width={292} height={112} max={40} weight={800} style={{color: C.ink}} />
          </div>
        </Card>
      </Rise>
    </Stage>
  );
};
