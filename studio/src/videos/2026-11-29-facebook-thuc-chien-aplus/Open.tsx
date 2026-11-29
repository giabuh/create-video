import React from 'react';
import {useFontsLoaded} from '../../fit';
import {enterAt, itemsAtShape, itemTime, useKit, useSeconds} from '../../kit';
import {z, type MotionProps} from '../../motion/schema';
import {Ring, WordRow} from './parts';
import {C, K, fbPose, posterFit} from './style';

export const OpenSchema = z.object({...itemsAtShape});

export const Open: React.FC<MotionProps<typeof OpenSchema>> = ({itemTimes}) => {
  const t = useSeconds();
  const {content} = useKit();
  const loaded = useFontsLoaded();
  if (!loaded) return null;

  const cx = content.x + content.w / 2;
  const t0 = itemTime(itemTimes, 0, 0.43);
  const t1 = itemTime(itemTimes, 1, 0.48);
  const t2 = itemTime(itemTimes, 2, 0.69);
  const t3 = itemTime(itemTimes, 3, 0.96);
  const t4 = itemTime(itemTimes, 4, 1.12);

  const fb = fbPose(cx, content.w);
  const fbSize = posterFit('Facebook', Math.min(680, content.w - 140), 240);
  const rowSize = posterFit('QUẢNG CÁO', content.w - 80, 148);
  const drift = Math.sin(t * 1.1) * 4;

  return (
    <div style={{position: 'absolute', inset: 0}}>
      <div
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: 0,
          height: 1000,
          background: 'linear-gradient(to bottom, rgba(11,21,48,.72), rgba(11,21,48,0))',
        }}
      />
      <div
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: 0,
          height: 900,
          backgroundImage: `radial-gradient(circle, ${C.ink} 2.6px, transparent 3px)`,
          backgroundSize: '16px 16px',
          opacity: 0.55,
          WebkitMaskImage: 'linear-gradient(to bottom, #000, transparent)',
        }}
      />
      <div style={{position: 'absolute', inset: 0, transform: `translateY(${drift}px)`}}>
        {t < t4 && (
          <div
            style={{
              position: 'absolute',
              left: cx - 20,
              top: fb.cy - 20,
              width: 40,
              height: 40,
              borderRadius: 20,
              background: C.marker,
              border: `5px solid ${C.ink}`,
              boxSizing: 'border-box',
              transform: `scale(${1 + 0.25 * Math.sin(t * 9)})`,
            }}
          />
        )}
        <WordRow words={['Tự', 'chạy']} at={[t0, t1]} t={t} size={rowSize} cy={310} />
        <WordRow words={['quảng', 'cáo']} at={[t2, t3]} t={t} size={rowSize} cy={495} />
        <WordRow words={['Facebook']} at={[t4]} t={t} size={fbSize} cy={fb.cy} />
        <Ring pose={fb} draw={enterAt(t, t4 + 0.3, K, 0.55)} />
      </div>
    </div>
  );
};
