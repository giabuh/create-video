import React from 'react';
import {useFontsLoaded, widthOf} from '../../fit';
import {fontFamily, headingFamily} from '../../fonts';
import {Content, FitText, enterAt, itemTime, itemsAtShape, useKit, useSeconds} from '../../kit';
import {lines, text, z, type MotionProps} from '../../motion/schema';
import {Pop, Stage} from './parts';
import {C, K, bubbleStyle, useSpringK} from './style';

export const TangleSchema = z.object({
  pieces: lines('Mảnh giao diện rối (mỗi dòng một mảnh)'),
  big: text('Số lớn khi gọn lại'),
  unit: text('Đơn vị đi kèm số lớn'),
  ...itemsAtShape,
});

type Props = MotionProps<typeof TangleSchema>;

const rnd = (i: number, k: number) => {
  const x = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453;
  return x - Math.floor(x);
};

const CHIP_W = 200;
const CHIP_H = 68;

const Chip: React.FC<{label: string; i: number; n: number; t0: number; t1: number; w: number; h: number}> = ({label, i, n, t0, t1, w, h}) => {
  const t = useSeconds();
  const sp = useSpringK(t, t0 + i * 0.07);
  const p = enterAt(t, t1 + (i % 3) * 0.06, K, 0.6);
  const row = i % 3;
  const col = Math.floor(i / 3);
  const inRow = Math.ceil((n - row) / 3);
  const rowW = inRow * CHIP_W + (inRow - 1) * 12;
  const tx = (w - rowW) / 2 + col * (CHIP_W + 12);
  const ty = 560 + row * 130 + 28;
  const sx = 30 + rnd(i, 1) * (w - CHIP_W - 60);
  const sy = 80 + rnd(i, 2) * (h - 420);
  const rot0 = (rnd(i, 3) - 0.5) * 36;
  const fall = (1 - Math.min(1, sp)) * -700;
  const x = sx + (tx - sx) * p;
  const y = sy + fall + (ty - sy) * p;
  const rot = rot0 * (1 - p) + Math.sin(t * 2 + i) * 3 * (1 - p);
  if (t < t0 + i * 0.07) return null;
  return (
    <div style={{position: 'absolute', left: x, top: y, width: CHIP_W, height: CHIP_H, transform: `rotate(${rot}deg)`}}>
      <div style={{...bubbleStyle(i % 2 ? 'in' : 'ai'), width: '100%', height: '100%', borderRadius: 22, display: 'flex', alignItems: 'center', justifyContent: 'center'}}>
        <FitText text={label} width={CHIP_W - 24} height={CHIP_H - 12} max={32} weight={700} wrap={false} style={{textAlign: 'center', color: C.ink}} />
      </div>
    </div>
  );
};

/** Clutter of small UI chips falls in, then snaps into three rows and a giant number names the tiers. */
export const Tangle: React.FC<Props> = ({pieces, big, unit, itemTimes}) => {
  const t = useSeconds();
  const {content} = useKit();
  const loaded = useFontsLoaded();
  if (!loaded) return null;
  const t0 = itemTime(itemTimes, 0, 0.1);
  const t1 = itemTime(itemTimes, 1, 1.6);
  const t2 = itemTime(itemTimes, 2, 2.4);
  const rowP = enterAt(t, t1, K, 0.5);
  const bigSize = 400;
  const bw = widthOf(big, bigSize, 900, headingFamily);

  return (
    <Stage>
      <Content>
        {[0, 1, 2].map((r) => (
          <div
            key={r}
            style={{position: 'absolute', left: 0, width: content.w, top: 560 + r * 130 + 10, height: 104, borderRadius: 30, background: 'rgba(255,212,0,.22)', border: `3px solid ${C.sun}`, boxSizing: 'border-box', opacity: rowP, transform: `scaleX(${0.6 + 0.4 * rowP})`}}
          />
        ))}
        {pieces.map((label, i) => (
          <Chip key={i} label={label} i={i} n={pieces.length} t0={t0} t1={t1} w={content.w} h={content.h} />
        ))}
        <Pop at={t2} side="out" style={{left: 0, top: 40, width: content.w, height: 440}}>
          <div style={{display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 28, height: '100%'}}>
            <div style={{fontFamily: headingFamily, fontWeight: 900, fontSize: bigSize, lineHeight: 1, color: C.sun, width: bw, textAlign: 'center'}}>{big}</div>
            <div style={{fontFamily, fontWeight: 800, fontSize: 130, lineHeight: 1.2, color: C.white, textTransform: 'lowercase'}}>{unit}</div>
          </div>
        </Pop>
      </Content>
    </Stage>
  );
};
