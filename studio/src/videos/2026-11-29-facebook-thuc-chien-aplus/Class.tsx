import React from 'react';
import {useFontsLoaded} from '../../fit';
import {enterAt, exitAt, itemsAtShape, itemTime, useKit, useSeconds} from '../../kit';
import {z, type MotionProps} from '../../motion/schema';
import {Ring, WordRow} from './parts';
import {C, K, badgeMetrics, knobPos, posterFit, useSpringK} from './style';

export const ClassSchema = z.object({...itemsAtShape});

const STROKE = {fill: 'none', stroke: C.ink, strokeWidth: 9, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const};

const Icon: React.FC<{kind: 'product' | 'teacher' | 'target'}> = ({kind}) => (
  <svg width={190} height={190} viewBox="0 0 200 200">
    {kind === 'product' && (
      <>
        <path d="M100 38 L160 68 L100 98 L40 68 Z" {...STROKE} fill={C.mist} />
        <path d="M40 68 L40 138 L100 168 L100 98 M160 68 L160 138 L100 168" {...STROKE} />
        <path d="M70 53 L130 83" stroke={C.marker} strokeWidth={14} strokeLinecap="round" />
      </>
    )}
    {kind === 'teacher' && (
      <>
        <circle cx={62} cy={78} r={26} {...STROKE} fill={C.mist} />
        <path d="M24 150 Q24 112 62 112 Q100 112 100 150 Z" {...STROKE} fill={C.mist} />
        <circle cx={138} cy={66} r={31} {...STROKE} fill={C.marker} />
        <path d="M92 156 Q92 108 138 108 Q184 108 184 156 Z" {...STROKE} fill={C.chalk} />
      </>
    )}
    {kind === 'target' && (
      <>
        <circle cx={100} cy={100} r={76} {...STROKE} />
        <circle cx={100} cy={100} r={48} {...STROKE} />
        <circle cx={100} cy={100} r={18} {...STROKE} fill={C.marker} />
      </>
    )}
  </svg>
);

const Badge: React.FC<{kind: 'product' | 'teacher' | 'target'; cx: number; cy: number; r: number; t: number; at: number; exitEnd?: number}> = ({
  kind,
  cx,
  cy,
  r,
  t,
  at,
  exitEnd,
}) => {
  const s = useSpringK(t, at);
  const o = exitEnd === undefined ? 1 : exitAt(t, exitEnd, K);
  if (t < at || o <= 0) return null;
  return (
    <div
      style={{
        position: 'absolute',
        left: cx - r,
        top: cy - r,
        width: r * 2,
        height: r * 2,
        borderRadius: r,
        background: C.chalk,
        border: `6px solid ${C.ink}`,
        boxSizing: 'border-box',
        boxShadow: `9px 11px 0 ${C.ink}`,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        opacity: Math.min(1, s * 3) * o,
        transform: `scale(${(0.5 + 0.5 * Math.min(1.08, s)) * (0.85 + 0.15 * o)})`,
      }}
    >
      <Icon kind={kind} />
    </div>
  );
};

export const Class: React.FC<MotionProps<typeof ClassSchema>> = ({itemTimes}) => {
  const t = useSeconds();
  const {content} = useKit();
  const loaded = useFontsLoaded();
  if (!loaded) return null;

  const cx = content.x + content.w / 2;
  const maxW = Math.min(720, content.w - 80);
  const {badge, ring} = badgeMetrics(cx);
  const {knob} = knobPos(content.x, content.y, content.w);

  const G = 0.62;
  const t0 = Math.max(G, itemTime(itemTimes, 0, 0.65));
  const t1 = Math.max(G, itemTime(itemTimes, 1, 0.8));
  const t2 = itemTime(itemTimes, 2, 2.58);
  const t3 = itemTime(itemTimes, 3, 2.85);
  const t4 = itemTime(itemTimes, 4, 3.18);
  const t5 = itemTime(itemTimes, 5, 4.34);
  const t6 = itemTime(itemTimes, 6, 4.7);
  const t7 = itemTime(itemTimes, 7, 5.03);

  const R = 2400 * enterAt(t, 0.05, K, 0.55);

  return (
    <div style={{position: 'absolute', inset: 0}}>
      <div
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: 0,
          height: 900,
          background: 'linear-gradient(to bottom, rgba(11,21,48,.55), rgba(11,21,48,0))',
        }}
      />
      <Badge kind="product" cx={badge.cx} cy={badge.cy} r={badge.r} t={t} at={t0} exitEnd={t2} />
      <WordRow words={['Sản', 'phẩm']} at={[t0, t1]} t={t} size={146} cy={600} exitEnd={t2} />
      <Badge kind="teacher" cx={badge.cx} cy={badge.cy} r={badge.r} t={t} at={t2} exitEnd={t5} />
      <WordRow words={['Cùng', 'giảng', 'viên']} at={[t2, t3, t4]} t={t} size={posterFit('Cùng giảng viên', maxW, 146)} cy={600} exitEnd={t5} />
      <Badge kind="target" cx={badge.cx} cy={badge.cy} r={badge.r} t={t} at={t5} />
      <WordRow words={['Thử', 'chiến', 'dịch']} at={[t5, t6, t7]} t={t} size={posterFit('Thử chiến dịch', maxW, 146)} cy={600} />
      <Ring pose={ring} draw={enterAt(t, t5 + 0.3, K, 0.5)} />
      {R < 2400 && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background: `radial-gradient(circle at ${knob.x}px ${knob.y}px, transparent ${R}px, ${C.ink} ${R}px, ${C.ink} ${R + 10}px, ${C.marker} ${R + 10}px)`,
          }}
        />
      )}
    </div>
  );
};
