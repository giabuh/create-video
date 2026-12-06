import React from 'react';
import {useFontsLoaded} from '../../fit';
import {fontFamily} from '../../fonts';
import {FitText, enterAt, itemTime, itemsAtShape, useKit, useSeconds} from '../../kit';
import {media, text, z, type MotionProps} from '../../motion/schema';
import {Mark, Person, PostAt, Rise, Stage, BUYERS, FRIENDS, RING, Out} from './parts';
import {C, K, POSE, T, clamp01, lerp, poseAt} from './style';

export const BreakoutSchema = z.object({
  photo: media('Ảnh trong bài đăng'),
  post: text('Nội dung bài đăng'),
  title: text('Tiêu đề (từ đầu được tô vàng)'),
  sub: text('Dòng phụ'),
  ...itemsAtShape,
});

type Props = MotionProps<typeof BreakoutSchema>;

const COL_W = 860; // left text column; friends' ring starts right of it

/** Scene 4: the friends ring breaks, the post arcs out to the buyers on the right; they light up, the chip turns green. Starts at POSE.ring, ends at POSE.crowd. */
export const Breakout: React.FC<Props> = ({photo, post, title, sub, itemTimes, layerSeconds}) => {
  const t = useSeconds();
  const {content} = useKit();
  const loaded = useFontsLoaded();
  if (!loaded) return null;
  const a0 = itemTime(itemTimes, 0, 0.1);
  const a1 = itemTime(itemTimes, 1, 1.4);
  const a2 = itemTime(itemTimes, 2, 2.4);
  const FLY = 0.75;
  const fp = clamp01((t - a1) / FLY);
  const base = poseAt(t, a1, a1 + FLY, POSE.ring, POSE.crowd);
  // hero move: lifts on an arc and tilts, then settles level
  const pose = {...base, y: base.y - 120 * Math.sin(Math.PI * fp), r: -9 * Math.sin(Math.PI * fp) * (1 - fp * 0.4)};
  const brk = K.ease(clamp01((t - a1) / 0.5)); // ring break
  const dim = enterAt(t, a0, K, 0.5); // left buyers dim under the text
  const msgs = pose.x > 1150 ? 1 : 0;
  const [first, ...rest] = title.split(' ');
  const right = BUYERS.filter((b) => b.x >= 1000).sort((p, q) => p.x - q.x);

  return (
    <Stage>
      <Out dur={layerSeconds}>
      {BUYERS.map((b, i) => {
        const ri = right.indexOf(b);
        const lit = ri < 0 ? 0 : K.ease(clamp01((t - (a1 + 0.2 + ri * 0.035)) / 0.35));
        const o = lerp(0.35, b.x < 1000 ? 0.15 : 0.35, dim);
        return <Person key={i} x={b.x} y={b.y} size={52} lit={lit} opacity={lerp(o, 1, lit)} />;
      })}
      <svg width={1920} height={1080} style={{position: 'absolute', inset: 0, opacity: 1 - brk, transform: `scale(${1 + 0.5 * brk})`, transformOrigin: `${RING.cx}px ${RING.cy}px`}}>
        <circle cx={RING.cx} cy={RING.cy} r={RING.r} fill="none" stroke={C.ink} strokeOpacity={0.2} strokeWidth={3} strokeDasharray="4 14" strokeLinecap="round" />
      </svg>
      {FRIENDS.map((f, i) => {
        const dx = f.x - RING.cx;
        const dy = f.y - RING.cy;
        const k = 0.18 * brk;
        return <Person key={i} x={f.x + dx * k} y={f.y + dy * k} size={64} opacity={1 - 0.85 * brk} />;
      })}
      <div style={{position: 'absolute', left: content.x, top: content.y + 250, width: COL_W, fontFamily}}>
        <Rise at={a0}>
          <div style={{...T.h1, lineHeight: 1.22, color: C.ink, whiteSpace: 'nowrap'}}>
            <Mark at={a2}>{first}</Mark> {rest.join(' ')}
          </div>
        </Rise>
        <Rise at={a1} style={{marginTop: 28}}>
          <FitText text={sub} width={COL_W} height={70} max={T.h3.fontSize} weight={800} wrap={false} style={{color: C.ink}} />
        </Rise>
      </div>
      </Out>
      <PostAt pose={pose} state={{photo, text: post, likes: 3, msgs}} />
    </Stage>
  );
};
