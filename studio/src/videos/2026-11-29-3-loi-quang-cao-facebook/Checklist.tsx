import React from 'react';
import {useFontsLoaded} from '../../fit';
import {FitText, itemTime, itemsAtShape, useKit, useSeconds} from '../../kit';
import {z, type MotionProps} from '../../motion/schema';
import {Badge, Card, Rise, Stage} from './parts';
import {C, K, cardRect, head, numeral, prog} from './style';

export const ChecklistSchema = z.object({
  mode: z.enum(['open', 'close']).default('open').describe('Chế độ (open / close)'),
  ...itemsAtShape,
});

type Props = MotionProps<typeof ChecklistSchema>;

const ROWS = ['Tả sản phẩm', 'Không trước/sau', 'Không mượn'] as const;

/** s2 opens three empty numbered slots under hero "3 lỗi"; s9 returns to the same slots and stamps green ticks. */
export const Checklist: React.FC<Props> = ({itemTimes, mode}) => {
  const t = useSeconds();
  const kit = useKit();
  const loaded = useFontsLoaded();
  if (!loaded) return null;

  const {card} = cardRect(kit);
  const open = mode !== 'close';
  const t0 = itemTime(itemTimes, 0, 0.2);
  const t1 = itemTime(itemTimes, 1, 0.6);
  const t2 = itemTime(itemTimes, 2, 1.5);
  const rowTimes = [t0, t1, t2];

  const rowH = open ? 148 : 220;
  const gap = open ? 26 : 36;
  const y0 = open ? 380 : 98;
  const rowW = card.w - 72;

  return (
    <Stage>
      <Card>
        {open && (
          <div
            style={{
              position: 'absolute',
              left: 36,
              right: 36,
              top: 48,
              textAlign: 'center',
              whiteSpace: 'nowrap',
            }}
          >
            <Rise at={t0} style={numeral(230, C.ink)}>
              3
            </Rise>
            {' '}
            <Rise at={t1} style={{...head(112, C.royal), marginLeft: 20}}>
              lỗi
            </Rise>
          </div>
        )}
        {ROWS.map((txt, i) => {
          const p = prog(t, 0.05 + i * K.stagger, 0.45);
          const y = y0 + i * (rowH + gap);
          const numR = open ? 42 : 46;
          const tickR = open ? 36 : 44;
          const revealAt = rowTimes[i];
          const textP = open ? 0 : prog(t, revealAt, 0.36);

          return (
            <div
              key={i}
              style={{
                position: 'absolute',
                left: 36,
                width: rowW,
                top: y,
                height: rowH,
                borderRadius: 34,
                background: C.paper,
                boxSizing: 'border-box',
                opacity: p,
                transform: `translateX(${(1 - p) * -54}px)`,
              }}
            >
              {/* Persistent royal slot number on the left */}
              <div
                style={{
                  position: 'absolute',
                  left: 24,
                  top: (rowH - numR * 2) / 2,
                  width: numR * 2,
                  height: numR * 2,
                  borderRadius: numR,
                  background: C.royal,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  ...numeral(Math.round(numR * 1.25), '#fff'),
                  paddingBottom: 3,
                }}
              >
                {i + 1}
              </div>

              {/* Middle slot: skeleton bar in s2, spoken rule text in s9 */}
              {open ? (
                <div
                  style={{
                    position: 'absolute',
                    left: 24 + numR * 2 + 24,
                    right: 24 + tickR * 2 + 24,
                    top: (rowH - 22) / 2,
                    height: 22,
                    borderRadius: 11,
                    background: C.mute,
                    opacity: 0.85,
                  }}
                />
              ) : (
                t >= revealAt && (
                  <div
                    style={{
                      position: 'absolute',
                      left: 24 + numR * 2 + 22,
                      top: (rowH - 86) / 2,
                      width: rowW - (24 + numR * 2 + 22) - (24 + tickR * 2 + 18),
                      height: 86,
                      display: 'flex',
                      alignItems: 'center',
                      opacity: textP,
                      transform: `translateY(${(1 - textP) * 18}px)`,
                    }}
                  >
                    <FitText
                      text={txt}
                      width={rowW - (24 + numR * 2 + 22) - (24 + tickR * 2 + 18)}
                      height={86}
                      max={52}
                      weight={800}
                      wrap={false}
                      style={{color: C.ink}}
                    />
                  </div>
                )
              )}

              {/* Right verdict badge slot: empty dashed ring in s2, green tick stamping on reveal in s9 */}
              <Badge
                at={open ? 999 : revealAt + 0.25}
                to="yes"
                cx={rowW - 24 - tickR}
                cy={rowH / 2}
                r={tickR}
              />
            </div>
          );
        })}
      </Card>
    </Stage>
  );
};
