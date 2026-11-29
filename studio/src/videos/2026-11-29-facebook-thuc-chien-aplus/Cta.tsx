import React from 'react';
import {Img, staticFile} from 'remotion';
import {useFontsLoaded, widthOf} from '../../fit';
import {fontFamily, headingFamily} from '../../fonts';
import {FitText, auditRole, enterAt, itemsAtShape, itemTime, useKit, useSeconds} from '../../kit';
import {text, z, type MotionProps} from '../../motion/schema';
import {Ring, Sheet, WordRow} from './parts';
import {C, K, badgeMetrics, posterFit, useSpringK} from './style';

export const CtaSchema = z.object({
  phone: text('Số điện thoại'),
  ...itemsAtShape,
});

const HANDSET =
  'M6.62 10.79c1.44 2.83 3.76 5.14 6.59 6.59l2.2-2.2c.27-.27.67-.36 1.02-.24 1.12.37 2.33.57 3.57.57.55 0 1 .45 1 1V20c0 .55-.45 1-1 1-9.39 0-17-7.61-17-17 0-.55.45-1 1-1h3.5c.55 0 1 .45 1 1 0 1.25.2 2.45.57 3.57.11.35.03.74-.25 1.02l-2.2 2.2z';

const PlaceTag: React.FC<{label: string; x: number; y: number; w: number; t: number; at: number; rot: number}> = ({
  label,
  x,
  y,
  w,
  t,
  at,
  rot,
}) => {
  const s = useSpringK(t, at);
  if (t < at) return null;
  return (
    <div
      style={{
        position: 'absolute',
        left: x,
        top: y,
        width: w,
        height: 86,
        opacity: Math.min(1, s * 3),
        transform: `translateY(${(1 - Math.min(1, s)) * 36}px) rotate(${rot}deg)`,
      }}
    >
      <Sheet light style={{inset: 0, borderRadius: 18, boxShadow: `7px 8px 0 ${C.ink}`}}>
        <svg width={36} height={36} viewBox="0 0 24 24" style={{position: 'absolute', left: 20, top: 20}}>
          <path d="M12 2C8.1 2 5 5.1 5 9c0 5.2 7 13 7 13s7-7.8 7-13c0-3.9-3.1-7-7-7zm0 9.5A2.5 2.5 0 1 1 12 6.5a2.5 2.5 0 0 1 0 5z" fill={C.royal} />
        </svg>
        <div style={{position: 'absolute', left: 66, top: 14}}>
          <FitText text={label} width={w - 86} height={54} max={42} weight={800} wrap={false} style={{color: C.ink}} />
        </div>
      </Sheet>
    </div>
  );
};

export const Cta: React.FC<MotionProps<typeof CtaSchema>> = ({phone, itemTimes, brand}) => {
  const t = useSeconds();
  const {content} = useKit();
  const loaded = useFontsLoaded();
  const t0 = itemTime(itemTimes, 0, 0.07);
  const t1 = itemTime(itemTimes, 1, 1.77);
  const logoS = useSpringK(t, t0 + 0.8);
  if (!loaded) return null;

  const cx = content.x + content.w / 2;
  const {badge, ring} = badgeMetrics(cx);
  const parts = phone.trim().split(/\s+/);
  const numSize = posterFit(phone, content.w - 60, 172);
  const nw = widthOf(phone.toUpperCase(), numSize, 900, headingFamily);
  const drift = Math.sin(t * 1.1) * 4;
  const cycle = (t - 0.3) / 1.1;
  const ph = cycle - Math.floor(cycle);
  const pulse = t > 0.3 ? ph : -1;
  const shake = t > 0.3 && ph < 0.4 ? Math.sin(t * 60) * 9 * (1 - ph / 0.4) : 0;
  const open = enterAt(t, 0, K, 0.25);

  const w1 = Math.min(410, Math.ceil(widthOf('Bình Dương', 42, 800, fontFamily) + 104));
  const w2 = Math.min(390, Math.ceil(widthOf('Biên Hòa', 42, 800, fontFamily) + 104));
  const gap = 24;
  const x0 = cx - (w1 + w2 + gap) / 2;
  const numCy = 640;
  const subY = 785;
  const tagY = 870;
  const logoY = 990;
  const subIn = enterAt(t, t0 + 0.45, K);

  return (
    <div style={{position: 'absolute', inset: 0}}>
      <div style={{position: 'absolute', inset: 0, background: 'rgba(11,21,48,.68)'}} />
      <div style={{position: 'absolute', inset: 0, transform: `translateY(${drift}px)`}}>
        {pulse >= 0 &&
          [0, 1].map((k) => {
            const p = Math.min(1, ph + k * 0.5 > 1 ? ph + k * 0.5 - 1 : ph + k * 0.5);
            const rr = badge.r + 54 + p * 130;
            return (
              <div
                key={k}
                style={{
                  position: 'absolute',
                  left: badge.cx - rr,
                  top: badge.cy - rr,
                  width: rr * 2,
                  height: rr * 2,
                  borderRadius: '50%',
                  border: `6px solid ${C.chalk}`,
                  boxSizing: 'border-box',
                  opacity: 0.65 * (1 - p),
                }}
              />
            );
          })}

        <div
          style={{
            position: 'absolute',
            left: badge.cx - badge.r,
            top: badge.cy - badge.r,
            width: badge.r * 2,
            height: badge.r * 2,
            borderRadius: badge.r,
            background: C.ink,
            border: `6px solid ${C.chalk}`,
            boxSizing: 'border-box',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            transform: `scale(${0.9 + 0.1 * open}) rotate(${shake}deg)`,
          }}
        >
          <svg width={136} height={136} viewBox="0 0 24 24">
            <path d={HANDSET} fill={C.marker} />
          </svg>
        </div>

        <Ring pose={ring} />
        <WordRow
          words={parts}
          at={parts.map((_, i) => t0 + 0.15 + i * 0.1)}
          t={t}
          size={numSize}
          cy={numCy}
          role="cta"
        />

        <svg width={1080} height={1920} style={{position: 'absolute', left: 0, top: 0, pointerEvents: 'none'}}>
          <path
            d={`M${cx - nw / 2} ${numCy + numSize * 0.62} q ${nw * 0.25} -12 ${nw * 0.5} 0 t ${nw * 0.5} 0`}
            fill="none"
            pathLength={1}
            strokeDasharray={1}
            strokeDashoffset={1 - enterAt(t, t0 + 0.7, K, 0.5)}
            stroke={C.ink}
            strokeWidth={18}
            strokeLinecap="round"
            transform="translate(4 5)"
          />
          <path
            d={`M${cx - nw / 2} ${numCy + numSize * 0.62} q ${nw * 0.25} -12 ${nw * 0.5} 0 t ${nw * 0.5} 0`}
            fill="none"
            pathLength={1}
            strokeDasharray={1}
            strokeDashoffset={1 - enterAt(t, t0 + 0.7, K, 0.5)}
            stroke={C.marker}
            strokeWidth={12}
            strokeLinecap="round"
          />
        </svg>

        {subIn > 0 && (
          <div style={{position: 'absolute', left: content.x + 20, top: subY, opacity: subIn, transform: `translateY(${(1 - subIn) * 16}px)`}}>
            <FitText
              text="Gọi tư vấn ngay"
              width={content.w - 40}
              height={60}
              max={42}
              weight={800}
              wrap={false}
              role="cta"
              style={{textAlign: 'center', color: C.marker, WebkitTextStroke: '4px ' + C.ink, paintOrder: 'stroke fill'}}
            />
          </div>
        )}

        <PlaceTag label="Bình Dương" x={x0} y={tagY} w={w1} t={t} at={t1} rot={-1.5} />
        <PlaceTag label="Biên Hòa" x={x0 + w1 + gap} y={tagY} w={w2} t={t} at={t1 + 0.12} rot={1.5} />

        {t >= t0 + 0.8 && brand.logo && (
          <div
            {...auditRole('logo')}
            style={{
              position: 'absolute',
              left: cx - 180,
              top: logoY,
              width: 360,
              height: 185,
              opacity: Math.min(1, logoS * 3),
              transform: `translateY(${(1 - Math.min(1, logoS)) * 32}px) rotate(1deg)`,
            }}
          >
            <Sheet light style={{inset: 0}}>
              <Img
                src={staticFile(brand.logo)}
                style={{position: 'absolute', left: 32, top: 18, width: 296, height: 146, objectFit: 'contain'}}
              />
            </Sheet>
          </div>
        )}
      </div>
    </div>
  );
};
