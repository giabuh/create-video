import React from 'react';
import {Easing} from 'remotion';
import {useFontsLoaded, widthOf} from '../../fit';
import {headingFamily} from '../../fonts';
import {FitText, Footage, enterAt, exitAt, itemsAtShape, itemTime, useKit, useSeconds} from '../../kit';
import {media, z, type MotionProps} from '../../motion/schema';
import {Ring, Sheet} from './parts';
import {C, K, clamp01, knobPos, type Pose} from './style';

export const StepsSchema = z.object({
  previewMedia: media('Ảnh minh họa mẫu quảng cáo'),
  ...itemsAtShape,
});

const TABS = ['Khách hàng', 'Quảng cáo', 'Báo cáo', 'Ngân sách'];
const BASE = [0.22, 0.3, 0.26, 0.4, 0.36, 0.5, 0.58];

const Person: React.FC<{cx: number; cy: number; on: number; pop: number}> = ({cx, cy, on, pop}) => (
  <g transform={`translate(${cx} ${cy}) scale(${pop})`}>
    <path d="M-42 44 Q-42 6 0 6 Q42 6 42 44 Z" fill={on > 0.5 ? C.chalk : 'none'} stroke={on > 0.5 ? C.ink : C.mist} strokeWidth={5} strokeLinejoin="round" />
    <circle cx={0} cy={-20} r={24} fill={on > 0.5 ? C.marker : 'none'} stroke={on > 0.5 ? C.ink : C.mist} strokeWidth={5} />
  </g>
);

export const Steps: React.FC<MotionProps<typeof StepsSchema>> = ({previewMedia, itemTimes, layerSeconds}) => {
  const t = useSeconds();
  const {content} = useKit();
  const loaded = useFontsLoaded();
  if (!loaded) return null;

  const S = [
    itemTime(itemTimes, 0, 0.27),
    itemTime(itemTimes, 1, 1.56),
    itemTime(itemTimes, 2, 2.79),
    itemTime(itemTimes, 3, 3.41),
  ];
  const {card, track, knob} = knobPos(content.x, content.y, content.w);
  const innerW = card.w - 10;

  const mockWin = (i: number) =>
    enterAt(t, i === 0 ? Math.max(S[0], 0.55) : S[i], K, 0.35) * (i < 2 ? exitAt(t, S[i + 1], K) : 1);
  const rise = enterAt(t, 0.1, K, 0.55);
  const bg = enterAt(t, 0, K, 0.55);

  const em = TABS.reduce((s, x) => s + widthOf(x.toUpperCase(), 100, 900, headingFamily), 0) / 100;
  const tabSize = Math.max(36, Math.min(44, (innerW - 72 - 3 * 22) / em));

  const budget = 0.3 + (0.8 - 0.3) * Easing.inOut(Easing.cubic)(clamp01((t - (S[3] + 0.35)) / 0.85));
  const factor = (0.45 + 0.9 * budget) / 0.72;
  const iris = clamp01((t - (layerSeconds - 0.42)) / 0.4);
  const R = 38 + 2400 * Easing.inOut(Easing.cubic)(iris);

  const lasso: Pose = {cx: 387, cy: 480, rx: 250, ry: 175, rot: -3};
  const sel = (r: number, c: number) => c >= 1 && c <= 3 && r >= 1 && r <= 2;
  const chart = enterAt(t, S[2], K, 0.2);
  const slider = enterAt(t, S[3], K, 0.35);

  return (
    <div style={{position: 'absolute', inset: 0}}>
      <div
        style={{
          position: 'absolute',
          inset: 0,
          background: `rgba(11,21,48,${0.62 * bg})`,
          backdropFilter: `blur(${bg * 24}px)`,
        }}
      />
      <div
        style={{
          position: 'absolute',
          left: card.x,
          top: card.y,
          width: card.w,
          height: card.h,
          transform: `translateY(${(1 - rise) * 1200}px) rotate(${(1 - rise) * -3}deg)`,
        }}
      >
        <Sheet style={{inset: 0}}>
          <div style={{position: 'absolute', left: 32, right: 32, top: 32, display: 'flex', justifyContent: 'space-between'}}>
            {TABS.map((x, i) => {
              const cur = t >= S[i] && (i === 3 || t < S[i + 1]);
              const p = enterAt(t, S[i], K);
              return (
                <div
                  key={x}
                  style={{
                    position: 'relative',
                    fontFamily: headingFamily,
                    fontWeight: 900,
                    textTransform: 'uppercase',
                    fontSize: tabSize,
                    lineHeight: 1.25,
                    color: C.chalk,
                    whiteSpace: 'nowrap',
                    opacity: t < S[i] ? 0 : cur ? 1 : 0.65,
                    transform: `translateY(${(1 - p) * 18}px)`,
                  }}
                >
                  {x}
                  <div
                    style={{
                      position: 'absolute',
                      left: 0,
                      bottom: -4,
                      height: 8,
                      width: `${cur ? enterAt(t, S[i] + 0.1, K, 0.3) * 100 : 0}%`,
                      background: C.marker,
                      borderRadius: 4,
                      boxShadow: `3px 3px 0 ${C.ink}`,
                    }}
                  />
                </div>
              );
            })}
          </div>

          {mockWin(0) > 0 && (
            <svg width={innerW - 24} height={600} style={{position: 'absolute', left: 12, top: 180, opacity: mockWin(0), overflow: 'visible'}}>
              {Array.from({length: 20}, (_, k) => {
                const r = Math.floor(k / 5);
                const c = k % 5;
                const at = Math.max(S[0], 0.55) + k * 0.012;
                const on = sel(r, c) ? enterAt(t, 1.05 + ((r - 1) * 3 + (c - 1)) * 0.06, K, 0.15) : 0;
                return (
                  <Person
                    key={k}
                    cx={c * 150 + 95}
                    cy={r * 145 + 75}
                    on={on}
                    pop={enterAt(t, at, K, 0.3) * (1 + 0.3 * on * (1 - on))}
                  />
                );
              })}
              <g transform="translate(8 -180)">
                <Ring pose={lasso} draw={enterAt(t, 0.8, K, 0.4)} width={14} />
              </g>
            </svg>
          )}

          {mockWin(1) > 0 && (
            <div
              style={{
                position: 'absolute',
                left: 44,
                top: 170,
                width: innerW - 88,
                height: 580,
                opacity: mockWin(1),
                transform: `translateY(${(1 - mockWin(1)) * 44}px)`,
              }}
            >
              <Sheet light style={{inset: 0, boxShadow: `8px 10px 0 ${C.ink}`}}>
                <div style={{position: 'absolute', left: 28, top: 24, width: 52, height: 52, borderRadius: 26, background: C.royal}} />
                <div style={{position: 'absolute', left: 96, top: 32, width: 220, height: 16, borderRadius: 8, background: C.ink, opacity: 0.8}} />
                <div style={{position: 'absolute', left: 96, top: 58, width: 140, height: 12, borderRadius: 6, background: C.mist}} />
                <Footage
                  src={previewMedia}
                  focus={[0.5, 0.45]}
                  style={{position: 'absolute', left: 28, top: 96, width: innerW - 144, height: 290, borderRadius: 14, border: `4px solid ${C.ink}`, boxSizing: 'border-box'}}
                />
                <div style={{position: 'absolute', left: 28, top: 410}}>
                  <FitText
                    text="Bài bán hàng"
                    width={innerW - 144}
                    height={68}
                    max={48}
                    weight={800}
                    wrap={false}
                    style={{color: C.ink}}
                  />
                </div>
                <div style={{position: 'absolute', left: 28, top: 492, width: (innerW - 144) * enterAt(t, S[1] + 0.35, K, 0.35), height: 16, borderRadius: 8, background: C.mist}} />
                <div style={{position: 'absolute', left: 28, top: 524, width: 380 * enterAt(t, S[1] + 0.45, K, 0.35), height: 16, borderRadius: 8, background: C.mist}} />
              </Sheet>
            </div>
          )}

          {t >= S[2] && (
            <div style={{position: 'absolute', inset: 0, opacity: chart, transform: `translateY(${(1 - chart) * 36}px)`}}>
              <div style={{position: 'absolute', left: 48, top: 630, width: innerW - 96, height: 5, background: C.chalk, borderRadius: 3}} />
              {BASE.map((b, i) => {
                const h = b * 360 * factor * enterAt(t, S[2] + 0.08 + i * 0.045, K, 0.4);
                const stepW = (innerW - 96) / BASE.length;
                return (
                  <div
                    key={i}
                    style={{
                      position: 'absolute',
                      left: 48 + i * stepW + 14,
                      width: stepW - 28,
                      top: 630 - h,
                      height: h,
                      background: i === 6 ? C.marker : C.chalk,
                      border: `4px solid ${C.ink}`,
                      borderBottom: 'none',
                      borderRadius: '8px 8px 0 0',
                      boxSizing: 'border-box',
                    }}
                  />
                );
              })}
            </div>
          )}

          {t >= S[3] && (
            <div style={{position: 'absolute', inset: 0, opacity: slider, transform: `translateY(${(1 - slider) * 36}px)`}}>
              <div style={{position: 'absolute', left: track.x, top: track.y - 8, width: track.w, height: 16, borderRadius: 8, background: 'rgba(238,243,255,.3)'}} />
              <div style={{position: 'absolute', left: track.x, top: track.y - 8, width: track.w * budget, height: 16, borderRadius: 8, background: C.marker}} />
              <div
                style={{
                  position: 'absolute',
                  left: track.x + track.w * budget - 38,
                  top: track.y - 38,
                  width: 76,
                  height: 76,
                  borderRadius: 38,
                  background: C.chalk,
                  border: `6px solid ${C.ink}`,
                  boxSizing: 'border-box',
                  boxShadow: `4px 5px 0 ${C.ink}`,
                }}
              />
            </div>
          )}
        </Sheet>
      </div>
      {iris > 0 && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background: C.marker,
            clipPath: `circle(${R}px at ${knob.x}px ${knob.y}px)`,
          }}
        />
      )}
    </div>
  );
};
