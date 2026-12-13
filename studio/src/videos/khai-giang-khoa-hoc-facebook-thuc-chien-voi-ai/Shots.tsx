import React from 'react';
import {AbsoluteFill} from 'remotion';
import {Footage, itemsAtShape, useKit, useSeconds} from '../../kit';
import {media, num, z, type MotionProps} from '../../motion/schema';
import {Backdrop, CreditSlot} from './ui';
import {C, clamp, rise} from './style';

/** Full-bleed footage shot: slow push-in, 5-frame zoom-blur whip in and out, soft scrim for the UI above it. */
export const ShotSchema = z.object({
  src: media('Tư liệu'),
  from: num('Điểm vào'),
  focus: num('Tâm ngang'),
  focusY: num('Tâm dọc').default(0.5),
  scrim: num('Độ tối', {min: 0, max: 0.7, step: 0.05}).default(0.2),
  ...itemsAtShape, // itemsAt[0] = the spoken word where the next shot cuts in: this one whips out and stops there
});
export const Shot: React.FC<MotionProps<typeof ShotSchema>> = ({src, from, focus, focusY, scrim, itemTimes, layerSeconds}) => {
  const t = useSeconds();
  const cut = itemTimes?.[0];
  if (cut !== undefined && t >= cut) return null;
  return <Backdrop src={src} from={from} focus={focus} focusY={focusY} scrim={scrim} layerSeconds={layerSeconds} t={t} cutAt={cut} />;
};

/** Landscape footage framed in a glass-edged strip over a blurred classroom backdrop. */
export const FrameSchema = z.object({
  src: media('Tư liệu'),
  from: num('Điểm vào'),
  focus: num('Tâm ngang'),
  top: num('Cách trên'),
  height: num('Cao'),
  scrim: num('Độ tối nền', {min: 0, max: 0.8, step: 0.05}).default(0.3),
  bg: media('Nền mờ').optional(),
  bgFrom: num('Nền mờ: điểm vào').default(0),
  ...itemsAtShape,
});
export const Frame: React.FC<MotionProps<typeof FrameSchema>> = ({src, from, focus, top, height, scrim, bg, bgFrom, itemTimes, layerSeconds}) => {
  const t = useSeconds();
  const {content} = useKit();
  const cut = itemTimes?.[0];
  if (cut !== undefined && t >= cut) return null;
  const dur = Math.max(0.5, Math.min(layerSeconds, cut ?? layerSeconds));
  const out = cut !== undefined ? clamp((t - (cut - 5 / 30)) / (5 / 30)) : 0;
  return (
    <AbsoluteFill style={{overflow: 'hidden', background: C.ink}}>
      {bg && <Backdrop src={bg} from={bgFrom} scrim={scrim} layerSeconds={layerSeconds} t={t} cutAt={cut} />}
      <div style={{position: 'absolute', left: content.x, top: content.y + top, width: content.w, height, ...rise(t, 0, {dy: 80, tilt: 8, out: cut})}}>
        <div style={{position: 'absolute', inset: 0, borderRadius: 40, overflow: 'hidden', border: '1.5px solid rgba(255,255,255,.5)', boxShadow: '0 36px 80px rgba(4,9,28,.55), inset 0 1.5px 0 rgba(255,255,255,.5)'}}>
          <div style={{position: 'absolute', inset: 0, transform: `scale(${1 + 0.08 * clamp(t / dur) + 0.05 * out})`, filter: out > 0.02 ? `blur(${out * 10}px)` : undefined}}>
            <Footage src={src} from={from} focus={[focus, 0.5]} credit="none" />
          </div>
        </div>
      </div>
      <CreditSlot src={src} slot={0} />
    </AbsoluteFill>
  );
};
