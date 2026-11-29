import React from 'react';
import {useFontsLoaded, widthOf} from '../../fit';
import {headingFamily} from '../../fonts';
import {FitText, enterAt, exitAt, itemsAtShape, itemTime, useKit, useSeconds} from '../../kit';
import {z, type MotionProps} from '../../motion/schema';
import {Ring, WordRow} from './parts';
import {C, K, fbPose, lerpPose, posterFit, type Pose} from './style';

export const PlaceSchema = z.object({...itemsAtShape});

const poseFor = (text: string, cx: number, maxW: number, cy: number, rot: number): Pose => {
  const s = posterFit(text, maxW, 210);
  return {cx, cy, rx: widthOf(text.toUpperCase(), s, 900, headingFamily) / 2 + 52, ry: s * 0.64, rot};
};

export const Place: React.FC<MotionProps<typeof PlaceSchema>> = ({itemTimes, layerSeconds}) => {
  const t = useSeconds();
  const {content} = useKit();
  const loaded = useFontsLoaded();
  if (!loaded) return null;

  const cx = content.x + content.w / 2;
  const maxW = Math.min(700, content.w - 120);
  const t0 = itemTime(itemTimes, 0, 0.12);
  const t1 = itemTime(itemTimes, 1, 0.28);
  const t2 = itemTime(itemTimes, 2, 3.06);
  const t3 = itemTime(itemTimes, 3, 3.24);
  const t4 = itemTime(itemTimes, 4, 3.49);

  const a = poseFor('Bình Dương', cx, maxW, 360, -1.5);
  const b = poseFor('Người mới', cx, maxW, 385, 1.5);
  const q = t < t2 ? lerpPose(fbPose(cx, content.w), a, enterAt(t, 0, K, 0.55)) : lerpPose(a, b, enterAt(t, t2, K, 0.55));
  const drift = Math.sin(t * 1.1) * 4;
  const sub = enterAt(t, t1, K) * exitAt(t, t2, K);

  return (
    <div style={{position: 'absolute', inset: 0}}>
      <div
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: 0,
          height: 900,
          background: 'linear-gradient(to bottom, rgba(11,21,48,.6), rgba(11,21,48,0))',
        }}
      />
      <div style={{position: 'absolute', inset: 0, transform: `translateY(${drift}px)`}}>
        <WordRow words={['Bình', 'Dương']} at={[t0, t1]} t={t} size={posterFit('Bình Dương', maxW, 210)} cy={360} exitEnd={t2} />
        {sub > 0 && (
          <div
            style={{
              position: 'absolute',
              left: content.x + 20,
              top: 525,
              opacity: sub,
              transform: `translateY(${(1 - sub) * 20}px)`,
            }}
          >
            <FitText
              text="Thuận An · Dĩ An"
              width={content.w - 40}
              height={70}
              max={46}
              weight={800}
              wrap={false}
              style={{
                textAlign: 'center',
                color: C.chalk,
                WebkitTextStroke: '5px ' + C.ink,
                paintOrder: 'stroke fill',
              }}
            />
          </div>
        )}
        <WordRow words={['Người', 'mới']} at={[t3, t4]} t={t} size={posterFit('Người mới', maxW, 210)} cy={385} exitEnd={layerSeconds} />
        <Ring pose={q} opacity={exitAt(t, layerSeconds, K)} />
      </div>
    </div>
  );
};
