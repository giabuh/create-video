import React from 'react';
import {AbsoluteFill} from 'remotion';
import {FitText, auditRole, exitAt, useKit, type AuditRole} from '../../kit';
import {C, K, clamp01, posterStyle, springAt, type Pose} from './style';

/* ---------------- poster type ---------------- */

/** One poster line; each word punches in with the shared spring on its spoken time. */
export const Row: React.FC<{
  words: string[];
  at: number[];
  t: number;
  size: number;
  cy: number;
  x?: number;
  w?: number;
  align?: 'left' | 'center';
  exitEnd?: number;
  color?: string;
  role?: AuditRole;
}> = ({words, at, t, size, cy, x, w, align = 'center', exitEnd, color, role}) => {
  const {content} = useKit();
  const firstAt = Math.min(...at);
  const out = exitEnd === undefined ? 1 : exitAt(t, exitEnd, K);
  if (t < firstAt || out <= 0) return null;
  return (
    <div
      {...(role ? auditRole(role) : {})}
      style={{
        position: 'absolute',
        left: x ?? content.x,
        width: w ?? content.w,
        top: cy,
        transform: 'translateY(-50%)',
        textAlign: align,
        opacity: out,
        ...posterStyle(size, color),
      }}
    >
      {words.map((word, i) => {
        const wAt = at[i] ?? firstAt;
        const s = springAt(t, wAt);
        const op = t < wAt ? 0 : Math.min(1, s * 3);
        return (
          <React.Fragment key={i}>
            {i > 0 ? ' ' : null}
            <span
              style={{
                display: 'inline-block',
                opacity: op,
                transform: `translateY(${(1 - Math.min(1.08, s)) * 28}px) rotate(${(1 - Math.min(1, s)) * -3}deg) scale(${0.9 + 0.1 * Math.min(1.08, s)})`,
              }}
            >
              {word}
            </span>
          </React.Fragment>
        );
      })}
    </div>
  );
};

/** Small chalk line in body type (stroked like the A+ location subline). Moves in by translate only. */
export const Line: React.FC<{text: string; t: number; at: number; cy: number; size?: number; color?: string; x?: number; w?: number; align?: 'left' | 'center'; role?: AuditRole}> = ({
  text,
  t,
  at,
  cy,
  size = 46,
  color = C.chalk,
  x,
  w,
  align = 'center',
  role,
}) => {
  const {content} = useKit();
  const s = springAt(t, at);
  if (t < at) return null;
  const width = w ?? content.w - 40;
  return (
    <div
      style={{
        position: 'absolute',
        left: x ?? content.x + 20,
        top: cy - size * 0.7,
        opacity: Math.min(1, s * 3),
        transform: `translateY(${(1 - Math.min(1, s)) * 18}px)`,
      }}
    >
      <FitText
        text={text}
        width={width}
        height={size * 1.4}
        max={size}
        weight={800}
        wrap={false}
        role={role}
        style={{textAlign: align, color, WebkitTextStroke: `${Math.round(size * 0.11)}px ${C.ink}`, paintOrder: 'stroke fill'}}
      />
    </div>
  );
};

/* ---------------- marker strokes ---------------- */

const Svg: React.FC<{children: React.ReactNode; opacity?: number}> = ({children, opacity = 1}) => (
  <svg width={1080} height={1920} style={{position: 'absolute', left: 0, top: 0, opacity, overflow: 'visible', pointerEvents: 'none'}}>
    {children}
  </svg>
);

/** A marker path drawn on (stroke-dashoffset) with a hard ink shadow under it. */
export const Mark: React.FC<{d: string; draw: number; width?: number; color?: string; opacity?: number}> = ({d, draw, width = 14, color = C.marker, opacity = 1}) => {
  if (draw <= 0 || opacity <= 0) return null;
  const common = {
    d,
    fill: 'none',
    pathLength: 1,
    strokeDasharray: 1,
    strokeDashoffset: 1 - clamp01(draw),
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
  };
  return (
    <Svg opacity={opacity}>
      <path {...common} stroke={C.ink} strokeWidth={width + 5} transform="translate(5 6)" opacity={0.85} />
      <path {...common} stroke={color} strokeWidth={width} />
    </Svg>
  );
};

const ringPath = (q: Pose) => {
  const pts: string[] = [];
  const n = 90;
  const sweep = Math.PI * 2 * 1.1;
  const th0 = -2.3;
  const c = Math.cos((q.rot * Math.PI) / 180);
  const s = Math.sin((q.rot * Math.PI) / 180);
  for (let i = 0; i <= n; i++) {
    const k = i / n;
    const th = th0 + sweep * k;
    const r = 1 + 0.045 * Math.sin(2 * th + 0.7) + 0.03 * Math.sin(3 * th) + 0.08 * (k - 0.5);
    const x = q.rx * r * Math.cos(th);
    const y = q.ry * r * Math.sin(th);
    pts.push(`${i ? 'L' : 'M'}${(q.cx + x * c - y * s).toFixed(1)} ${(q.cy + x * s + y * c).toFixed(1)}`);
  }
  return pts.join(' ');
};

/** Signature hand-drawn yellow marker loop. */
export const Ring: React.FC<{pose: Pose; draw?: number; opacity?: number; width?: number}> = ({pose, draw = 1, opacity = 1, width = 16}) => (
  <Mark d={ringPath(pose)} draw={draw} opacity={opacity} width={width} />
);

/** Slightly wavy underline from x0 to x1 at y. */
export const underline = (x0: number, x1: number, y: number) => {
  const w = x1 - x0;
  return `M${x0} ${y} q ${w * 0.25} -12 ${w * 0.5} 0 t ${w * 0.5} 0`;
};

/** Marker strike across a line: one pass out, one loose pass back, the words stay legible. */
export const scribble = (x0: number, x1: number, cy: number, h: number) => {
  const w = x1 - x0;
  const pts = [
    [0, 0.02],
    [1, -0.12],
    [0.06, 0.16],
    [1.03, 0.04],
  ];
  return pts.map(([fx, fy], i) => `${i ? 'L' : 'M'}${(x0 + w * fx).toFixed(1)} ${(cy + h * fy).toFixed(1)}`).join(' ');
};

/* ---------------- checkbox ---------------- */

/** Empty chalk checkbox (hand-drawn square) that a yellow marker tick fills on `tickAt`. */
export const Box: React.FC<{x: number; cy: number; size: number; t: number; at: number; tickAt?: number; exitEnd?: number}> = ({x, cy, size, t, at, tickAt, exitEnd}) => {
  const s = springAt(t, at);
  const out = exitEnd === undefined ? 1 : exitAt(t, exitEnd, K);
  if (t < at || out <= 0) return null;
  const y = cy - size / 2;
  const sq = `M${x + 4} ${y + 6} L${x + size - 2} ${y + 2} L${x + size + 2} ${y + size - 4} L${x + 2} ${y + size + 1} Z`;
  const tick = `M${x + size * 0.18} ${y + size * 0.52} L${x + size * 0.42} ${y + size * 0.8} L${x + size * 1.05} ${y - size * 0.12}`;
  const tp = tickAt === undefined ? 0 : clamp01((t - tickAt) / 0.22);
  return (
    <div style={{position: 'absolute', inset: 0, opacity: Math.min(1, s * 3) * out, transform: `translateY(${(1 - Math.min(1, s)) * 24}px)`}}>
      <Svg>
        <path d={sq} fill="rgba(11,21,48,.35)" stroke={C.ink} strokeWidth={size * 0.13} strokeLinejoin="round" transform="translate(5 6)" />
        <path d={sq} fill="none" stroke={C.chalk} strokeWidth={size * 0.09} strokeLinejoin="round" />
      </Svg>
      <Mark d={tick} draw={tp} width={size * 0.17} />
    </div>
  );
};

/* ---------------- chips, badge ---------------- */

const PIN = 'M12 2C8.1 2 5 5.1 5 9c0 5.2 7 13 7 13s7-7.8 7-13c0-3.9-3.1-7-7-7zm0 9.5A2.5 2.5 0 1 1 12 6.5a2.5 2.5 0 0 1 0 5z';

/** Chalk location plate with a pin (A+ PlaceTag). Translate-only entrance so the label never dips under the size floor. */
export const PinChip: React.FC<{label: string; x: number; y: number; w: number; t: number; at: number; rot?: number}> = ({label, x, y, w, t, at, rot = 0}) => {
  const s = springAt(t, at);
  if (t < at) return null;
  return (
    <div
      style={{
        position: 'absolute',
        left: x,
        top: y,
        width: w,
        height: 86,
        boxSizing: 'border-box',
        borderRadius: 18,
        border: `5px solid ${C.ink}`,
        background: C.chalk,
        boxShadow: `7px 8px 0 ${C.ink}`,
        opacity: Math.min(1, s * 3),
        transform: `translateY(${(1 - Math.min(1, s)) * 36}px) rotate(${rot}deg)`,
      }}
    >
      <svg width={36} height={36} viewBox="0 0 24 24" style={{position: 'absolute', left: 18, top: 20}}>
        <path d={PIN} fill={C.royal} />
      </svg>
      <div style={{position: 'absolute', left: 62, top: 13}}>
        <FitText text={label} width={w - 82} height={54} max={42} weight={800} wrap={false} style={{color: C.ink}} />
      </div>
    </div>
  );
};

/** Small marker-yellow label plate in condensed caps (e.g. "HIỂU LẦM"). */
export const Tag: React.FC<{label: string; x: number; y: number; t: number; at: number; size?: number; rot?: number}> = ({label, x, y, t, at, size = 54, rot = -3}) => {
  const s = springAt(t, at);
  if (t < at) return null;
  return (
    <div
      style={{
        position: 'absolute',
        left: x,
        top: y,
        padding: `${size * 0.08}px ${size * 0.36}px`,
        borderRadius: 12,
        border: `5px solid ${C.ink}`,
        background: C.marker,
        boxShadow: `7px 8px 0 ${C.ink}`,
        fontFamily: posterStyle(size).fontFamily,
        fontWeight: 900,
        fontSize: size,
        lineHeight: 1.15,
        textTransform: 'uppercase',
        color: C.ink,
        whiteSpace: 'nowrap',
        opacity: Math.min(1, s * 3),
        transform: `translateX(${(1 - Math.min(1, s)) * -40}px) rotate(${rot}deg)`,
      }}
    >
      {label}
    </div>
  );
};

/** Circular chalk icon badge with ink border and hard shadow (A+ Class badge). Icon only, no text. */
export const Badge: React.FC<{cx: number; cy: number; r: number; t: number; at: number; fill?: string; children: React.ReactNode; spin?: number}> = ({
  cx,
  cy,
  r,
  t,
  at,
  fill = C.chalk,
  children,
  spin = 0,
}) => {
  const s = springAt(t, at);
  if (t < at) return null;
  return (
    <div
      style={{
        position: 'absolute',
        left: cx - r,
        top: cy - r,
        width: r * 2,
        height: r * 2,
        borderRadius: r,
        background: fill,
        border: `6px solid ${fill === C.ink ? C.chalk : C.ink}`,
        boxSizing: 'border-box',
        boxShadow: `9px 11px 0 ${C.ink}`,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        opacity: Math.min(1, s * 3),
        transform: `scale(${0.5 + 0.5 * Math.min(1.08, s)}) rotate(${spin}deg)`,
      }}
    >
      {children}
    </div>
  );
};

const STROKE = {fill: 'none', stroke: C.ink, strokeWidth: 9, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const};

export const IconPair: React.FC<{size: number}> = ({size}) => (
  <svg width={size} height={size} viewBox="0 0 200 200">
    <circle cx={62} cy={78} r={26} {...STROKE} fill={C.mist} />
    <path d="M24 150 Q24 112 62 112 Q100 112 100 150 Z" {...STROKE} fill={C.mist} />
    <circle cx={138} cy={66} r={31} {...STROKE} fill={C.marker} />
    <path d="M92 156 Q92 108 138 108 Q184 108 184 156 Z" {...STROKE} fill={C.chalk} />
  </svg>
);

export const IconSpark: React.FC<{size: number}> = ({size}) => (
  <svg width={size} height={size} viewBox="0 0 200 200">
    <path d="M100 22 C108 72 128 92 178 100 C128 108 108 128 100 178 C92 128 72 108 22 100 C72 92 92 72 100 22 Z" {...STROKE} fill={C.marker} />
    <path d="M156 30 C159 46 164 51 180 54 C164 57 159 62 156 78 C153 62 148 57 132 54 C148 51 153 46 156 30 Z" {...STROKE} strokeWidth={7} fill={C.chalk} />
  </svg>
);

const HANDSET =
  'M6.62 10.79c1.44 2.83 3.76 5.14 6.59 6.59l2.2-2.2c.27-.27.67-.36 1.02-.24 1.12.37 2.33.57 3.57.57.55 0 1 .45 1 1V20c0 .55-.45 1-1 1-9.39 0-17-7.61-17-17 0-.55.45-1 1-1h3.5c.55 0 1 .45 1 1 0 1.25.2 2.45.57 3.57.11.35.03.74-.25 1.02l-2.2 2.2z';
export const IconPhone: React.FC<{size: number}> = ({size}) => (
  <svg width={size} height={size} viewBox="0 0 24 24">
    <path d={HANDSET} fill={C.marker} />
  </svg>
);

/* ---------------- stages and shading ---------------- */

/** Light ink gradient on one edge only (legibility, never a full-frame darkening), with optional A+ halftone dots. */
export const Shade: React.FC<{side: 'top' | 'bottom'; height?: number; strength?: number; dots?: boolean}> = ({side, height = 900, strength = 0.55, dots}) => {
  const dir = side === 'top' ? 'to bottom' : 'to top';
  const pos: React.CSSProperties = side === 'top' ? {top: 0} : {bottom: 0};
  return (
    <>
      <div style={{position: 'absolute', left: 0, right: 0, height, ...pos, background: `linear-gradient(${dir}, rgba(11,21,48,${strength}), rgba(11,21,48,0))`}} />
      {dots && (
        <div
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            height: height * 0.9,
            ...pos,
            backgroundImage: `radial-gradient(circle, ${C.ink} 2.6px, transparent 3px)`,
            backgroundSize: '16px 16px',
            opacity: 0.45,
            WebkitMaskImage: `linear-gradient(${dir}, #000, transparent)`,
          }}
        />
      )}
    </>
  );
};

/** Full-bleed blueprint sheet: royal fill, faint chalk grid, paper grain. */
export const Blueprint: React.FC<{style?: React.CSSProperties}> = ({style}) => (
  <AbsoluteFill style={{background: C.royal, ...style}}>
    <AbsoluteFill
      style={{
        backgroundImage:
          'linear-gradient(rgba(238,243,255,.09) 2px, transparent 2px), linear-gradient(90deg, rgba(238,243,255,.09) 2px, transparent 2px)',
        backgroundSize: '48px 48px',
        backgroundPosition: '6px 0',
      }}
    />
    <svg width="100%" height="100%" style={{position: 'absolute', inset: 0, opacity: 0.08, mixBlendMode: 'multiply', pointerEvents: 'none'}}>
      <filter id="kg-sheet-grain">
        <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed={4} />
        <feColorMatrix type="saturate" values="0" />
      </filter>
      <rect width="100%" height="100%" filter="url(#kg-sheet-grain)" />
    </svg>
  </AbsoluteFill>
);
