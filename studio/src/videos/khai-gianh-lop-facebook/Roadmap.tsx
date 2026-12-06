import React from 'react';
import {useFontsLoaded} from '../../fit';
import {fontFamily, headingFamily} from '../../fonts';
import {enterAt, itemTime, itemsAtShape, useKit, useSeconds} from '../../kit';
import {lines, media, text, z, type MotionProps} from '../../motion/schema';
import {Eyebrow, Mark, Out, PostAt, Rise, Stage} from './parts';
import {C, K, POSE, T, clamp01, poseAt} from './style';

export const RoadmapSchema = z.object({
  photo: media('Ảnh trong bài đăng'),
  post: text('Nội dung bài đăng'),
  eyebrow: text('Dòng nhỏ phía trên'),
  steps: lines('Bốn bước của lộ trình (mỗi dòng một bước)'),
  ...itemsAtShape,
});

type Props = MotionProps<typeof RoadmapSchema>;

const NODE = 84;
const PITCH = 150;
const TOP = 215; // y of the first node's top

/** Scene 6: a vertical rail fills in step with the voice, post glides from dock to right. Ends at POSE.right with step 2 marked. */
export const Roadmap: React.FC<Props> = ({photo, post, eyebrow, steps, itemTimes, layerSeconds}) => {
  const FLAG_FROM = layerSeconds - 0.7; // the writing step is flagged in the last 0.7 s (fades out in the last 0.25 s)
  const t = useSeconds();
  const {content} = useKit();
  const loaded = useFontsLoaded();
  if (!loaded) return null;
  const at = steps.map((_, i) => itemTime(itemTimes, i, 0.1 + i * 0.8));
  const pose = poseAt(t, 0, 0.6, POSE.dock, POSE.right);
  const nx = content.x + 12; // inset so the yellow ring stays inside the margin
  const railX = nx + NODE / 2;
  const cy = (i: number) => TOP + NODE / 2 + i * PITCH;
  // progress: segment i -> i+1 runs in the 0.45 s before step i+1's word
  let fillY = cy(0);
  for (let i = 0; i < steps.length - 1; i++) {
    const s = Math.max(at[i], at[i + 1] - 0.45);
    fillY = Math.max(fillY, cy(i) + (cy(i + 1) - cy(i)) * K.ease(clamp01((t - s) / (at[i + 1] - s))));
  }
  if (t < at[0]) fillY = cy(0);
  const active = at.reduce((a, x, i) => (t >= x ? i : a), -1);
  const flag = enterAt(t, FLAG_FROM, K, 0.35);

  return (
    <Stage>
      <PostAt pose={pose} state={{photo, text: post, likes: 3, msgs: 1}} />
      <Out dur={layerSeconds} fade={0.25}>
      <Rise at={0.15} style={{position: 'absolute', left: content.x, top: content.y + 60}}>
        <Eyebrow text={eyebrow} />
      </Rise>
      {/* rail: grey track + navy fill */}
      <div style={{position: 'absolute', left: railX - 3, top: cy(0), width: 6, height: cy(steps.length - 1) - cy(0), borderRadius: 3, background: C.line}} />
      <div style={{position: 'absolute', left: railX - 3, top: cy(0), width: 6, height: fillY - cy(0), borderRadius: 3, background: C.navy}} />
      {steps.map((name, i) => {
        const lit = t >= at[i];
        const done = i < active;
        const isActive = i === active;
        const pop = lit ? 1 + 0.18 * Math.sin(clamp01((t - at[i]) / 0.4) * Math.PI) : 1;
        const ring = isActive ? (i === steps.length - 1 ? 1 - flag : 1) : 0;
        return (
          <React.Fragment key={i}>
            <div
              style={{
                position: 'absolute', left: nx, top: cy(i) - NODE / 2, width: NODE, height: NODE, borderRadius: NODE / 2, boxSizing: 'border-box',
                background: lit ? C.navy : C.paper, border: `3px solid ${lit ? C.navy : 'rgba(11,21,48,.22)'}`,
                boxShadow: `0 0 0 ${8 * ring}px ${C.sun}`, transform: `scale(${pop})`,
                display: 'flex', alignItems: 'center', justifyContent: 'center', color: lit ? C.card : C.muted,
              }}
            >
              {done ? (
                <svg width={44} height={44} viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="#fff" strokeWidth={3.4} strokeLinecap="round" strokeLinejoin="round" /></svg>
              ) : (
                <span style={{fontFamily: headingFamily, fontWeight: 900, fontSize: 48, lineHeight: 1}}>{String(i + 1).padStart(2, '0')}</span>
              )}
            </div>
            <div style={{position: 'absolute', left: nx + NODE + 36, top: cy(i) - 26, ...T.h3, fontFamily, whiteSpace: 'nowrap', color: lit ? C.ink : C.muted}}>
              {i === 1 ? <Mark at={FLAG_FROM}>{name}</Mark> : name}
            </div>
          </React.Fragment>
        );
      })}
      </Out>
    </Stage>
  );
};
