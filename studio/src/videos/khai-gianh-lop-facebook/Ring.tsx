import React from 'react';
import {useFontsLoaded} from '../../fit';
import {fontFamily} from '../../fonts';
import {enterAt, exitAt, itemTime, itemsAtShape, useSeconds} from '../../kit';
import {media, text, z, type MotionProps} from '../../motion/schema';
import {BUYERS, FRIENDS, PostAt, Person, RING, Stage} from './parts';
import {C, K, POSE, SHADOW, T, poseAt} from './style';

export const RingSchema = z.object({
  photo: media('Ảnh trong bài đăng'),
  post: text('Nội dung bài đăng'),
  friends: text('Nhãn nhóm bạn bè'),
  buyers: text('Nhãn nhóm người cần mua'),
  ...itemsAtShape,
});

type Props = MotionProps<typeof RingSchema>;

const pill: React.CSSProperties = {display: 'inline-flex', alignItems: 'center', gap: 12, padding: '10px 26px', borderRadius: 999, border: `1.5px solid ${C.line}`, boxShadow: SHADOW, color: C.ink, fontFamily, whiteSpace: 'nowrap', ...T.small, fontSize: 34};

/** Scene 3: camera pulls back, post shrinks into a ring of friends; unseen buyers fill the wide band outside. Starts at POSE.right, ends at POSE.ring. */
export const Ring: React.FC<Props> = ({photo, post, friends, buyers, itemTimes, layerSeconds}) => {
  const t = useSeconds();
  const loaded = useFontsLoaded();
  if (!loaded) return null;
  const a0 = itemTime(itemTimes, 0, 0.1);
  const a1 = itemTime(itemTimes, 1, 0.9);
  const a2 = itemTime(itemTimes, 2, 2.0);
  const pose = poseAt(t, a0, a0 + 0.8, POSE.right, POSE.ring);
  const ringP = enterAt(t, a1, K, 0.6);
  const out = exitAt(t, layerSeconds, K, 0.3);

  return (
    <Stage>
      <svg width={1920} height={1080} style={{position: 'absolute', left: 0, top: 0}}>
        <circle cx={RING.cx} cy={RING.cy} r={RING.r} fill="none" stroke={C.ink} strokeOpacity={0.2 * ringP} strokeWidth={3} strokeDasharray="4 14" strokeLinecap="round" transform={`rotate(-90 ${RING.cx} ${RING.cy})`} />
      </svg>
      {BUYERS.map((b, i) => {
        const p = enterAt(t, a2 + i * 0.03, K);
        return (
          <div key={i} style={{opacity: p * 0.35, filter: 'blur(1.5px)', transform: `scale(${0.8 + 0.2 * p})`, transformOrigin: `${b.x}px ${b.y}px`}}>
            <Person x={b.x} y={b.y} size={52} />
          </div>
        );
      })}
      {FRIENDS.map((f, i) => {
        const p = enterAt(t, a1 + i * K.stagger, K);
        return (
          <div key={i} style={{opacity: p, transform: `scale(${0.6 + 0.4 * p})`, transformOrigin: `${f.x}px ${f.y}px`}}>
            <Person x={f.x} y={f.y} size={64} />
          </div>
        );
      })}
      <PostAt pose={pose} state={{photo, text: post, likes: 3, msgs: 0}} />
      <div style={{position: 'absolute', left: 0, width: 1920, top: 96, display: 'flex', justifyContent: 'center', opacity: enterAt(t, a1 + 0.3, K) * out, transform: `translateY(${(1 - enterAt(t, a1 + 0.3, K)) * 16}px)`}}>
        <div style={{...pill, background: C.sun}}>{friends}</div>
      </div>
      <div style={{position: 'absolute', left: 0, width: 1920, top: 818, display: 'flex', justifyContent: 'center', opacity: enterAt(t, a2 + 0.3, K) * out, transform: `translateY(${(1 - enterAt(t, a2 + 0.3, K)) * 16}px)`}}>
        <div style={{...pill, background: C.card, borderRadius: 999}}>
          <svg width={30} height={30} viewBox="0 0 24 24" fill="none" stroke={C.no} strokeWidth={2.4} strokeLinecap="round">
            <path d="M1.5 12S5.5 5 12 5s10.5 7 10.5 7-4 7-10.5 7S1.5 12 1.5 12z" />
            <circle cx={12} cy={12} r={3} />
            <path d="M3 21L21 3" />
          </svg>
          {buyers}
        </div>
      </div>
    </Stage>
  );
};
