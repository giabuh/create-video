import React from 'react';
import {useFontsLoaded} from '../../fit';
import {itemTime, itemsAtShape, useKit, useSeconds} from '../../kit';
import {z, type MotionProps} from '../../motion/schema';
import {Badge, Card, Stage, Tag} from './parts';
import {C, cardRect, clamp01, head, prog} from './style';

export const PairSchema = z.object({
  ...itemsAtShape,
});

type Props = MotionProps<typeof PairSchema>;

const Face: React.FC<{after?: boolean}> = ({after}) => (
  <svg width={368} height={490} viewBox="0 0 380 500">
    <rect width={380} height={500} fill={after ? '#CFE0FF' : '#DADFEC'} />
    <path d="M40 500 Q40 340 190 340 Q340 340 340 500 Z" fill={after ? C.royal : '#9AA3BD'} />
    <circle cx={190} cy={235} r={92} fill={after ? '#FFFFFF' : '#C3CADB'} />
    {!after &&
      [150, 175, 200].map((y, i) => (
        <path
          key={i}
          d={`M${140 + i * 6} ${y} Q190 ${y - 14} ${240 - i * 6} ${y}`}
          stroke="#8892AB"
          strokeWidth={6}
          fill="none"
          strokeLinecap="round"
        />
      ))}
    {after && (
      <>
        <path
          d="M300 90 l10 26 l26 10 l-26 10 l-10 26 l-10 -26 l-26 -10 l26 -10z"
          fill={C.sun}
        />
        <circle cx={150} cy={232} r={7} fill={C.royal} />
        <circle cx={230} cy={232} r={7} fill={C.royal} />
        <path
          d="M158 268 Q190 292 222 268"
          stroke={C.royal}
          strokeWidth={7}
          fill="none"
          strokeLinecap="round"
        />
      </>
    )}
  </svg>
);

const Chip: React.FC<{at: number; text: string}> = ({at, text}) => {
  const t = useSeconds();
  if (t < at) return null;
  const p = prog(t, at, 0.36);
  return (
    <div
      style={{
        display: 'block',
        padding: '10px 32px 14px',
        borderRadius: 40,
        background: C.paper,
        border: `4px solid ${C.mute}`,
        opacity: p,
        transform: `translateY(${(1 - p) * 24}px)`,
        ...head(50, C.ink),
        whiteSpace: 'nowrap',
      }}
    >
      {text}
    </div>
  );
};

/** s5: Before/After pair drops in, red X crosses both frames, badge stamps red, chips name weight loss & wrinkle claims. */
export const Pair: React.FC<Props> = ({itemTimes}) => {
  const t = useSeconds();
  const kit = useKit();
  const loaded = useFontsLoaded();
  if (!loaded) return null;

  const {card} = cardRect(kit);
  const tr = itemTime(itemTimes, 1, 0.8);
  const sa = itemTime(itemTimes, 2, 1.3);
  const gi = itemTime(itemTimes, 3, 2.0);
  const tri = itemTime(itemTimes, 4, 2.6);
  const nh = itemTime(itemTimes, 5, 2.9);

  const rej = nh + 0.25;
  const rp = prog(t, rej, 0.4);
  const slump = prog(t, rej + 0.1, 0.5);

  const drop = (at: number, leftTilt: boolean): React.CSSProperties => {
    const p = prog(t, at, 0.52);
    return {
      opacity: p,
      transform: `translateY(${(1 - p) * -100}px) rotate(${(1 - p) * (leftTilt ? -7 : 7)}deg)`,
    };
  };

  const tileW = Math.floor((card.w - 104) / 2);
  const leftX = 36;
  const rightX = card.w - 36 - tileW;

  return (
    <Stage>
      <Card>
        <div
          style={{
            position: 'absolute',
            left: 0,
            top: 0,
            right: 0,
            height: 700,
            transform: `translateY(${slump * 20}px) rotate(${slump * -1.2}deg)`,
            filter: `saturate(${1 - 0.65 * slump})`,
          }}
        >
          {[
            {x: leftX, after: false, at: tr, label: 'Trước'},
            {x: rightX, after: true, at: sa, label: 'Sau'},
          ].map((tile) => (
            <div
              key={tile.label}
              style={{
                position: 'absolute',
                left: tile.x,
                top: 112,
                width: tileW,
                height: 490,
                borderRadius: 34,
                overflow: 'hidden',
                boxShadow: '0 20px 30px -14px rgba(11,21,48,.35)',
                ...drop(tile.at, !tile.after),
              }}
            >
              <Face after={tile.after} />
              <div
                style={{
                  position: 'absolute',
                  left: 0,
                  right: 0,
                  bottom: 0,
                  height: 106,
                  background: 'rgba(11,21,48,.84)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  ...head(58, '#fff'),
                }}
              >
                {tile.label}
              </div>
            </div>
          ))}
        </div>

        {/* Red X crossing both tiles */}
        <svg
          width={card.w}
          height={700}
          style={{
            position: 'absolute',
            left: 0,
            top: 0,
            overflow: 'visible',
            pointerEvents: 'none',
            transform: `translateY(${slump * 20}px) rotate(${slump * -1.2}deg)`,
          }}
        >
          <path
            d={`M48 96 L${card.w - 48} 618`}
            stroke={C.no}
            strokeWidth={24}
            strokeLinecap="round"
            pathLength={1}
            strokeDasharray={1}
            strokeDashoffset={1 - clamp01(rp * 2)}
          />
          <path
            d={`M${card.w - 48} 96 L48 618`}
            stroke={C.no}
            strokeWidth={24}
            strokeLinecap="round"
            pathLength={1}
            strokeDasharray={1}
            strokeDashoffset={1 - clamp01(rp * 2 - 1)}
          />
        </svg>

        {/* Bottom scope chips */}
        <div
          style={{
            position: 'absolute',
            left: 24,
            right: 24,
            top: 726,
            display: 'flex',
            justifyContent: 'center',
            gap: 24,
          }}
        >
          <Chip at={gi} text="giảm cân" />
          <Chip at={tri} text="trị nhăn" />
        </div>
      </Card>
      <Tag n="2" />
      <Badge at={rej + 0.25} to="no" />
    </Stage>
  );
};
