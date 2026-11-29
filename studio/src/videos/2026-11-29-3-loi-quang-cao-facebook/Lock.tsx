import React from 'react';
import {useFontsLoaded} from '../../fit';
import {itemTime, itemsAtShape, useKit, useSeconds} from '../../kit';
import {z, type MotionProps} from '../../motion/schema';
import {Badge, Card, Stage, Tag} from './parts';
import {C, cardRect, head, prog, useSpringK} from './style';

export const LockSchema = z.object({
  ...itemsAtShape,
});

type Props = MotionProps<typeof LockSchema>;

const Padlock: React.FC<{at: number}> = ({at}) => {
  const t = useSeconds();
  const s = useSpringK(t, at);
  const p = prog(t, at + 0.12, 0.25);
  const shake = t > at + 0.35 && t < at + 0.7 ? Math.sin((t - at) * 70) * 5 : 0;
  if (t < at) return null;
  return (
    <svg
      width={116}
      height={128}
      viewBox="0 0 190 210"
      style={{
        opacity: Math.min(1, s * 3),
        transform: `scale(${0.5 + 0.5 * Math.min(1.1, s)}) rotate(${shake}deg)`,
        filter: 'drop-shadow(0 10px 18px rgba(11,21,48,.28))',
      }}
    >
      <path
        d={`M52 100 V${72 - (1 - p) * 26} Q52 24 95 24 Q138 24 138 ${72 - (1 - p) * 26} V100`}
        fill="none"
        stroke={C.ink}
        strokeWidth={22}
        strokeLinecap="round"
      />
      <rect x={24} y={96} width={142} height={104} rx={26} fill={C.no} stroke="#fff" strokeWidth={8} />
      <circle cx={95} cy={142} r={13} fill="#fff" />
      <rect x={90} y={146} width={10} height={28} rx={5} fill="#fff" />
    </svg>
  );
};

/** s7: Generic logo tile and music note tile; red padlocks snap shut on both, red X badge stamps. */
export const Lock: React.FC<Props> = ({itemTimes}) => {
  const t = useSeconds();
  const kit = useKit();
  const loaded = useFontsLoaded();
  if (!loaded) return null;

  const {card} = cardRect(kit);
  const lg = itemTime(itemTimes, 1, 0.7);
  const mu = itemTime(itemTimes, 2, 1.2);
  const ng = itemTime(itemTimes, 3, 1.6);
  const ch = itemTime(itemTimes, 4, 2.3);
  const ph = itemTime(itemTimes, 5, 2.8);

  const tileAnim = (at: number): React.CSSProperties => {
    const p = prog(t, at, 0.5);
    return {opacity: p, transform: `translateY(${(1 - p) * 54}px) scale(${0.86 + 0.14 * p})`};
  };

  const dim = prog(t, ch + 0.1, 0.3);
  const pillP = prog(t, ng, 0.38);
  const tileW = Math.floor((card.w - 104) / 2);
  const leftX = 36;
  const rightX = card.w - 36 - tileW;

  return (
    <Stage>
      <Card>
        {/* Generic geometric emblem tile (never a real third-party logo) */}
        <div
          style={{
            position: 'absolute',
            left: leftX,
            top: 184,
            width: tileW,
            height: 430,
            borderRadius: 44,
            background: 'linear-gradient(135deg, #DCE6FF, #F4F7FF)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            ...tileAnim(lg),
          }}
        >
          <svg width={200} height={200} viewBox="-100 -100 200 200" style={{opacity: 1 - 0.18 * dim, transform: 'translateY(-18px)'}}>
            <path d="M0 -88 L76 -44 L76 44 L0 88 L-76 44 L-76 -44 Z" fill={C.royal} />
            <path
              d="M0 -50 L12 -12 L50 -12 L19 10 L31 48 L0 25 L-31 48 L-19 10 L-50 -12 L-12 -12 Z"
              fill={C.sun}
            />
          </svg>
          <div style={{position: 'absolute', right: 20, bottom: 20}}>
            <Padlock at={ch + 0.1} />
          </div>
        </div>

        {/* Musical note tile */}
        <div
          style={{
            position: 'absolute',
            left: rightX,
            top: 184,
            width: tileW,
            height: 430,
            borderRadius: 44,
            background: 'linear-gradient(135deg, #FFF3C2, #FFFBEA)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            ...tileAnim(mu),
          }}
        >
          <svg width={200} height={200} viewBox="-100 -100 200 200" style={{opacity: 1 - 0.18 * dim, transform: 'translateY(-18px)'}}>
            <path
              d="M-20 -70 L60 -88 V40"
              fill="none"
              stroke={C.ink}
              strokeWidth={16}
              strokeLinejoin="round"
            />
            <path d="M-20 -70 V58" stroke={C.ink} strokeWidth={16} />
            <ellipse cx={-48} cy={62} rx={34} ry={26} fill={C.ink} />
            <ellipse cx={32} cy={44} rx={34} ry={26} fill={C.ink} />
          </svg>
          <div style={{position: 'absolute', right: 20, bottom: 20}}>
            <Padlock at={ch + 0.26} />
          </div>
        </div>

        {/* Bottom label pill — single block so audit measures one phrase */}
        {t >= ng && (
          <div
            style={{
              position: 'absolute',
              left: 0,
              right: 0,
              top: 708,
              textAlign: 'center',
              opacity: pillP,
              transform: `translateY(${(1 - pillP) * 24}px)`,
            }}
          >
            <div
              style={{
                display: 'inline-block',
                padding: '12px 40px 16px',
                borderRadius: 46,
                background: C.ink,
                boxShadow: '0 16px 32px rgba(11,21,48,.3)',
                ...head(60, '#fff'),
                whiteSpace: 'nowrap',
              }}
            >
              của người <span style={{color: C.sun}}>khác</span>
            </div>
          </div>
        )}
      </Card>
      <Tag n="3" />
      <Badge at={ph + 0.1} to="no" />
    </Stage>
  );
};
