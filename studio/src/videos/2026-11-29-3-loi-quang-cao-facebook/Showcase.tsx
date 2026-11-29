import React from 'react';
import {useFontsLoaded} from '../../fit';
import {Footage, itemTime, itemsAtShape, useKit, useSeconds} from '../../kit';
import {media, z, type MotionProps} from '../../motion/schema';
import {Badge, Card, Plate, Stage, Tag} from './parts';
import {C, cardRect, clamp01, head, prog, useSpringK} from './style';

export const ShowcaseSchema = z.object({
  photo: media('Ảnh tự chụp (chế độ phone)').optional(),
  mode: z.enum(['jar', 'phone']).default('jar').describe('Chế độ (jar / phone)'),
  ...itemsAtShape,
});

type Props = MotionProps<typeof ShowcaseSchema>;

const NoteIcon: React.FC = () => (
  <svg width={40} height={46} viewBox="-30 -40 60 80" style={{marginRight: 12, flex: 'none'}}>
    <path d="M-6 -30 L22 -36 V18" fill="none" stroke={C.sun} strokeWidth={8} strokeLinejoin="round" />
    <path d="M-6 -30 V26" stroke={C.sun} strokeWidth={8} />
    <ellipse cx={-16} cy={28} rx={14} ry={11} fill={C.sun} />
    <ellipse cx={12} cy={20} rx={14} ry={11} fill={C.sun} />
  </svg>
);

/** Clean studio product-jar illustration for s6 (replaces child-hand photo per Decision #4). */
const ProductJarStage: React.FC<{t: number; focusAt: number; w: number; h: number}> = ({t, focusAt, w, h}) => {
  const s = useSpringK(t, focusAt);
  const scale = 0.92 + 0.08 * Math.min(1.06, s);
  const bob = Math.sin(t * 2.1) * 6;
  const sparkle = prog(t, focusAt + 0.1, 0.4);
  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        borderRadius: 44,
        overflow: 'hidden',
        background: 'radial-gradient(circle at 50% 42%, #FFFFFF 0%, #E7EEFF 52%, #CEDBFF 100%)',
      }}
    >
      {/* Subtle studio light ring */}
      <div
        style={{
          position: 'absolute',
          left: (w - 560) / 2,
          top: 90,
          width: 560,
          height: 560,
          borderRadius: 280,
          background: 'radial-gradient(circle, rgba(255,212,0,.18) 0%, rgba(255,255,255,0) 68%)',
        }}
      />
      <svg
        width={w}
        height={h}
        viewBox="0 0 840 940"
        style={{position: 'absolute', inset: 0}}
      >
        {/* Studio pedestal & soft shadow */}
        <ellipse cx={420} cy={612} rx={260} ry={44} fill="#C6D5F8" />
        <ellipse cx={420} cy={598} rx={260} ry={42} fill="#FFFFFF" />
        <ellipse cx={420} cy={596} rx={165} ry={24} fill="rgba(11,21,48,.16)" />

        {/* Product jar with clean lid and abstract label lines */}
        <g transform={`translate(420, ${420 + bob}) scale(${scale}) translate(-420, -420)`}>
          {/* Jar body */}
          <rect x={265} y={348} width={310} height={224} rx={58} fill="#7CA7F2" />
          <rect x={265} y={348} width={310} height={224} rx={58} fill="url(#jarGrad)" />
          {/* Gloss highlight */}
          <rect x={294} y={376} width={34} height={164} rx={17} fill="#FFFFFF" opacity={0.35} />
          {/* Clean minimalist label */}
          <rect x={338} y={404} width={196} height={114} rx={24} fill="#FFFFFF" opacity={0.95} />
          <rect x={368} y={434} width={136} height={16} rx={8} fill={C.royal} opacity={0.85} />
          <rect x={368} y={464} width={96} height={12} rx={6} fill={C.mute} />
          <rect x={368} y={486} width={68} height={12} rx={6} fill={C.mute} />
          {/* Jar rim & white screw lid */}
          <rect x={282} y={316} width={276} height={42} rx={14} fill="#DCE7FF" />
          <rect x={252} y={248} width={336} height={78} rx={28} fill="#FFFFFF" stroke={C.royal} strokeWidth={8} />
          <rect x={284} y={268} width={92} height={18} rx={9} fill="#E4EAFB" />
          {/* Soft cream accent arc peeking near rim */}
          <path d="M350 248 Q420 220 490 248" fill="none" stroke={C.sun} strokeWidth={9} strokeLinecap="round" opacity={0.9} />
        </g>

        {/* Subtle sparkle stars */}
        <g opacity={sparkle}>
          <path
            d="M625 220 l10 26 l26 10 l-26 10 l-10 26 l-10 -26 l-26 -10 l26 -10z"
            fill={C.sun}
          />
          <path
            d="M210 295 l7 18 l18 7 l-18 7 l-7 18 l-7 -18 l-18 -7 l18 -7z"
            fill={C.royal}
            opacity={0.7}
          />
        </g>

        <defs>
          <linearGradient id="jarGrad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#94BAFF" />
            <stop offset="55%" stopColor="#3B6CD8" />
            <stop offset="100%" stopColor="#1E3A8A" />
          </linearGradient>
        </defs>
      </svg>
    </div>
  );
};

/** s6 (drawn studio product jar) & s8 (web photo via kit <Footage> with automatic <Credit>). */
export const Showcase: React.FC<Props> = ({photo, itemTimes, mode}) => {
  const t = useSeconds();
  const kit = useKit();
  const loaded = useFontsLoaded();
  if (!loaded) return null;

  const {card} = cardRect(kit);
  const jar = mode === 'jar';
  const t0 = itemTime(itemTimes, 0, 0.3);
  const t1 = itemTime(itemTimes, 1, 0.7);
  const t2 = itemTime(itemTimes, 2, 1.1);
  const t4 = itemTime(itemTimes, 4, 1.8);

  const flash = jar || t < t1 ? 0 : 1 - clamp01((t - t1) / 0.3);
  const br = prog(t, t1 - 0.15, 0.3);
  const musicP = prog(t, t2, 0.36);

  return (
    <Stage>
      <Card style={{background: C.soft, overflow: 'hidden'}}>
        {jar || !photo ? (
          <ProductJarStage t={t} focusAt={t0} w={card.w} h={card.h} />
        ) : (
          <Footage
            src={photo}
            focus={[0.5, 0.92]}
            style={{width: '100%', height: '100%', borderRadius: 44}}
          />
        )}

        {/* Viewfinder corners & shutter flash on phone capture scene (s8) */}
        {!jar && (
          <>
            {[
              [0, 0],
              [1, 0],
              [0, 1],
              [1, 1],
            ].map(([x, y], i) => (
              <div
                key={i}
                style={{
                  position: 'absolute',
                  left: 110 + x * (card.w - 220) - (x ? 52 : 0),
                  top: 390 + y * 250 - (y ? 52 : 0),
                  width: 52,
                  height: 52,
                  boxSizing: 'border-box',
                  opacity: br,
                  transform: `scale(${1.35 - 0.35 * br})`,
                  borderTop: y ? 'none' : '8px solid #fff',
                  borderBottom: y ? '8px solid #fff' : 'none',
                  borderLeft: x ? 'none' : '8px solid #fff',
                  borderRight: x ? '8px solid #fff' : 'none',
                  borderRadius: 6,
                  pointerEvents: 'none',
                }}
              />
            ))}
            <div
              style={{
                position: 'absolute',
                inset: 0,
                background: '#fff',
                opacity: flash * 0.75,
                pointerEvents: 'none',
              }}
            />
          </>
        )}

        {/* Plates kept cleanly above <Credit> (bottom-left of Footage) */}
        {jar && (
          <Plate
            size={64}
            style={{left: 132, top: 726}}
            words={[
              {w: 'Chính', at: t1},
              {w: 'sản phẩm', at: t2, hi: true},
            ]}
          />
        )}

        {!jar && (
          <>
            <Plate
              size={56}
              style={{left: 36, top: 136}}
              words={[
                {w: 'Ảnh', at: t0},
                {w: 'tự chụp', at: t1, hi: true},
              ]}
            />
            {t >= t2 && (
              <div
                style={{
                  position: 'absolute',
                  left: 36,
                  top: 754,
                  display: 'inline-flex',
                  alignItems: 'center',
                  padding: '12px 34px 14px 24px',
                  borderRadius: 48,
                  background: C.ink,
                  boxShadow: '0 18px 36px rgba(11,21,48,.35)',
                  opacity: musicP,
                  transform: `translateY(${(1 - musicP) * 24}px)`,
                }}
              >
                <NoteIcon />
                <span style={{...head(52, '#fff'), whiteSpace: 'nowrap'}}>
                  Nhạc <span style={{color: C.sun}}>có giấy phép</span>
                </span>
              </div>
            )}
          </>
        )}
      </Card>
      <Tag at={-9} n={jar ? '2' : '3'} />
      <Badge at={jar ? t2 + 0.25 : t4 + 0.1} to="yes" />
    </Stage>
  );
};
