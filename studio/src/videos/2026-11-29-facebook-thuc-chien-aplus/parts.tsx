import React from 'react';
import {spring, useVideoConfig} from 'remotion';
import {auditRole, exitAt, useKit, type AuditRole} from '../../kit';
import {C, K, posterStyle, type Pose} from './style';

/** Centered poster headline row inside the safe content width, measured as one text block. */
export const WordRow: React.FC<{
  words: string[];
  at: number[];
  t: number;
  size: number;
  cy: number;
  exitEnd?: number;
  role?: AuditRole;
}> = ({words, at, t, size, cy, exitEnd, role}) => {
  const {content} = useKit();
  const {fps} = useVideoConfig();
  const firstAt = Math.min(...at);
  const out = exitEnd === undefined ? 1 : exitAt(t, exitEnd, K);
  if (t < firstAt || out <= 0) return null;

  return (
    <div
      {...(role ? auditRole(role) : {})}
      style={{
        position: 'absolute',
        left: content.x,
        width: content.w,
        top: cy,
        transform: 'translateY(-50%)',
        textAlign: 'center',
        opacity: out,
        ...posterStyle(size),
      }}
    >
      {words.map((w, i) => {
        const wAt = at[i] ?? firstAt;
        const s = t < wAt ? 0 : spring({frame: Math.max(0, Math.round((t - wAt) * fps)), fps, config: K.spring});
        const wOp = t < wAt ? 0 : Math.min(1, s * 3);
        const yOff = (1 - Math.min(1.08, s)) * 28;
        const rot = (1 - Math.min(1, s)) * -3;
        const sc = 0.9 + 0.1 * Math.min(1.08, s);
        return (
          <React.Fragment key={i}>
            {i > 0 ? ' ' : null}
            <span
              style={{
                display: 'inline-block',
                opacity: wOp,
                transform: `translateY(${yOff}px) rotate(${rot}deg) scale(${sc})`,
              }}
            >
              {w}
            </span>
          </React.Fragment>
        );
      })}
    </div>
  );
};

const ringPath = (q: Pose) => {
  const pts: string[] = [];
  const n = 90;
  const sweep = Math.PI * 2 * 1.1;
  const th0 = -2.3;
  for (let i = 0; i <= n; i++) {
    const k = i / n;
    const th = th0 + sweep * k;
    const r = 1 + 0.045 * Math.sin(2 * th + 0.7) + 0.03 * Math.sin(3 * th) + 0.08 * (k - 0.5);
    const x = q.rx * r * Math.cos(th);
    const y = q.ry * r * Math.sin(th);
    const c = Math.cos((q.rot * Math.PI) / 180);
    const s = Math.sin((q.rot * Math.PI) / 180);
    pts.push(`${i ? 'L' : 'M'}${(q.cx + x * c - y * s).toFixed(1)} ${(q.cy + x * s + y * c).toFixed(1)}`);
  }
  return pts.join(' ');
};

/** Signature hand-drawn yellow marker loop. */
export const Ring: React.FC<{pose: Pose; draw?: number; opacity?: number; width?: number}> = ({
  pose,
  draw = 1,
  opacity = 1,
  width = 16,
}) => {
  if (draw <= 0 || opacity <= 0) return null;
  const d = ringPath(pose);
  const common = {
    fill: 'none',
    pathLength: 1,
    strokeDasharray: 1,
    strokeDashoffset: 1 - draw,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
  };
  return (
    <svg width={1080} height={1920} style={{position: 'absolute', left: 0, top: 0, opacity, overflow: 'visible', pointerEvents: 'none'}}>
      <path d={d} {...common} stroke={C.ink} strokeWidth={width + 4} transform="translate(5 6)" opacity={0.85} />
      <path d={d} {...common} stroke={C.marker} strokeWidth={width} />
    </svg>
  );
};

export const Sheet: React.FC<{style?: React.CSSProperties; children?: React.ReactNode; light?: boolean}> = ({
  style,
  children,
  light,
}) => (
  <div
    style={{
      position: 'absolute',
      borderRadius: 24,
      boxSizing: 'border-box',
      border: `5px solid ${light ? C.ink : C.chalk}`,
      overflow: 'hidden',
      background: light ? C.chalk : C.royal,
      boxShadow: `12px 14px 0 ${C.ink}`,
      ...style,
    }}
  >
    {!light && (
      <div
        style={{
          position: 'absolute',
          inset: 0,
          backgroundImage:
            'linear-gradient(rgba(238,243,255,.09) 2px, transparent 2px), linear-gradient(90deg, rgba(238,243,255,.09) 2px, transparent 2px)',
          backgroundSize: '48px 48px',
        }}
      />
    )}
    <svg width="100%" height="100%" style={{position: 'absolute', inset: 0, opacity: 0.07, mixBlendMode: 'multiply', pointerEvents: 'none'}}>
      <filter id="aplus-sheet-grain">
        <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed={4} />
        <feColorMatrix type="saturate" values="0" />
      </filter>
      <rect width="100%" height="100%" filter="url(#aplus-sheet-grain)" />
    </svg>
    {children}
  </div>
);
