import React from 'react';
import {useFontsLoaded} from '../../fit';
import {itemTime, itemsAtShape, useKit, useSeconds} from '../../kit';
import {z, type MotionProps} from '../../motion/schema';
import {Badge, Card, Rise, Stage, Tag} from './parts';
import {C, cardRect, clamp01, head, prog, useSpringK} from './style';

export const AdMockSchema = z.object({
  mode: z.enum(['strike', 'swap']).default('strike').describe('Chế độ (strike / swap)'),
  ...itemsAtShape,
});

type Props = MotionProps<typeof AdMockSchema>;

const BAD_WORDS = ['Bạn', 'có', 'bị', 'tiểu', 'đường', 'không?'] as const;

const JarIllustration: React.FC<{pop: number}> = ({pop}) => (
  <svg width={270} height={270} viewBox="0 0 300 300" style={{transform: `scale(${pop})`}}>
    <rect x={60} y={110} width={180} height={140} rx={34} fill={C.royal} />
    <rect x={50} y={72} width={200} height={50} rx={18} fill="#fff" stroke={C.royal} strokeWidth={10} />
    <rect x={92} y={150} width={116} height={64} rx={14} fill="#fff" opacity={0.92} />
    <rect x={106} y={168} width={88} height={12} rx={6} fill={C.mute} />
    <rect x={106} y={190} width={56} height={12} rx={6} fill={C.mute} />
  </svg>
);

const Skel: React.FC<{w: number | string; h?: number}> = ({w, h = 22}) => (
  <div style={{width: w, height: h, borderRadius: h / 2, background: C.mute, opacity: 0.8}} />
);

/** s3 types the offending line and strikes it; s4 keeps the struck line dimmed at top and pops in "Mô tả sản phẩm". */
export const AdMock: React.FC<Props> = ({itemTimes, mode}) => {
  const t = useSeconds();
  const kit = useKit();
  const loaded = useFontsLoaded();
  const swap = mode === 'swap';

  const t0 = itemTime(itemTimes, 0, 0.2);
  const t1 = itemTime(itemTimes, 1, 0.8);
  const t2 = itemTime(itemTimes, 2, 1.1);
  const t3 = itemTime(itemTimes, 3, 1.4);
  const t4 = itemTime(itemTimes, 4, 1.7);
  const t5 = itemTime(itemTimes, 5, 2.0);
  const t6 = itemTime(itemTimes, 6, 2.3);
  const wordTimes = [t1, t2, t3, t4, t5, t6];

  const jarPop = useSpringK(t, swap ? t1 : 999);
  if (!loaded) return null;

  const {card} = cardRect(kit);
  const innerW = card.w - 88;
  const strikeAt = t6 + 0.25;
  const strike = swap ? 1 : prog(t, strikeAt, 0.4);
  const goodStart = t0;
  const goodFade = prog(t, goodStart, 0.3);

  return (
    <Stage>
      <Card still={swap}>
        {/* Ad header: brand avatar + skeleton lines */}
        <div
          style={{
            position: 'absolute',
            left: 44,
            top: 86,
            right: 44,
            display: 'flex',
            alignItems: 'center',
            gap: 22,
          }}
        >
          <div style={{width: 78, height: 78, borderRadius: 39, background: C.royal, flex: 'none'}} />
          <div style={{display: 'flex', flexDirection: 'column', gap: 14, flex: 1}}>
            <Skel w={290} h={22} />
            <Skel w={180} h={16} />
          </div>
        </div>

        {/* Offending copy: hero in s3, dimmed struck-through contrast in s4 */}
        {(swap || t >= t1) && (
          <div
            style={{
              position: 'absolute',
              left: 44,
              top: swap ? 188 : 210,
              width: innerW,
              height: swap ? 100 : 185,
              opacity: swap ? 0.65 : 1,
            }}
          >
            <div
              style={{
                display: 'block',
                ...head(swap ? 38 : 62, strike > 0.45 ? C.mutedText : C.ink),
              }}
            >
              {BAD_WORDS.map((w, i) => (
                <React.Fragment key={i}>
                  {i > 0 ? ' ' : null}
                  {swap ? (
                    <span>{w}</span>
                  ) : (
                    <Rise at={wordTimes[i]}>{w}</Rise>
                  )}
                </React.Fragment>
              ))}
            </div>
            <svg
              width={innerW}
              height={swap ? 92 : 176}
              style={{position: 'absolute', left: 0, top: 0, overflow: 'visible', pointerEvents: 'none'}}
            >
              <path
                d={swap ? `M-4 72 L${innerW - 80} 12` : `M-6 158 L${innerW + 4} 14`}
                stroke={C.no}
                strokeWidth={swap ? 8 : 14}
                strokeLinecap="round"
                pathLength={1}
                strokeDasharray={1}
                strokeDashoffset={1 - clamp01(strike * 2)}
              />
              <path
                d={swap ? `M-4 14 L${innerW - 80} 72` : `M-6 16 L${innerW + 4} 158`}
                stroke={C.no}
                strokeWidth={swap ? 8 : 14}
                strokeLinecap="round"
                pathLength={1}
                strokeDasharray={1}
                strokeDashoffset={1 - clamp01(strike * 2 - 1)}
              />
            </svg>
          </div>
        )}

        {/* Replacement copy in s4: "Mô tả sản phẩm" with animated green underline */}
        {swap && t >= goodStart && (
          <div
            style={{
              position: 'absolute',
              left: 44,
              top: 308,
              width: innerW,
              height: 126,
              opacity: goodFade,
            }}
          >
            <div style={{display: 'block', ...head(68, C.ink)}}>
              <Rise at={goodStart}>Mô tả</Rise>{' '}
              <Rise at={t1}>sản</Rise>{' '}
              <Rise at={t2}>phẩm</Rise>
            </div>
            <svg
              width={560}
              height={28}
              style={{position: 'absolute', left: 0, top: 96, overflow: 'visible'}}
            >
              <path
                d="M4 14 Q 140 2 280 14 T 556 12"
                fill="none"
                stroke={C.yes}
                strokeWidth={11}
                strokeLinecap="round"
                pathLength={1}
                strokeDasharray={1}
                strokeDashoffset={1 - prog(t, t2 + 0.15, 0.4)}
              />
            </svg>
          </div>
        )}

        {/* Product creative box */}
        <div
          style={{
            position: 'absolute',
            left: 44,
            right: 44,
            top: 462,
            height: 348,
            borderRadius: 30,
            background: 'linear-gradient(135deg, #DCE6FF, #F4F7FF)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <JarIllustration
            pop={swap ? 1 + 0.11 * Math.sin(clamp01((t - t1) / 0.6) * Math.PI) * jarPop : 1}
          />
        </div>

        {/* Footer reaction skeleton */}
        <div style={{position: 'absolute', left: 44, right: 44, top: 848, display: 'flex', gap: 28}}>
          <Skel w={150} h={24} />
          <Skel w={150} h={24} />
          <Skel w={150} h={24} />
        </div>
      </Card>
      <Tag at={swap ? -9 : 0} n="1" />
      <Badge
        at={swap ? t2 + 0.2 : strikeAt + 0.25}
        to={swap ? 'yes' : 'no'}
        from={swap ? 'no' : undefined}
      />
    </Stage>
  );
};
