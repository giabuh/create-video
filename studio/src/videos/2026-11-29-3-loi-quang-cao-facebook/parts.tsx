// Shared visual parts for "Review desk" built on studio/src/kit.
import React from 'react';
import {auditRole, useKit, useSeconds} from '../../kit';
import {C, K, cardRect, clamp01, head, numeral, prog, useSpringK} from './style';

export const Stage: React.FC<{children?: React.ReactNode; dark?: boolean}> = ({children, dark}) => {
  const t = useSeconds();
  return (
    <div style={{position: 'absolute', inset: 0, overflow: 'hidden', background: dark ? 'transparent' : C.paper}}>
      {!dark && (
        <>
          <div
            style={{
              position: 'absolute',
              inset: 0,
              background:
                'radial-gradient(ellipse 900px 700px at 15% 8%, rgba(30,58,138,.16), transparent 70%), radial-gradient(ellipse 800px 600px at 95% 70%, rgba(255,212,0,.14), transparent 70%)',
            }}
          />
          <div
            style={{
              position: 'absolute',
              inset: -44,
              backgroundImage: 'radial-gradient(circle, rgba(30,58,138,.16) 2.6px, transparent 3px)',
              backgroundSize: '44px 44px',
              transform: `translate(${(t * 4) % 44}px, ${(t * 2.5) % 44}px)`,
            }}
          />
        </>
      )}
      {children}
    </div>
  );
};

export const Card: React.FC<{
  still?: boolean;
  style?: React.CSSProperties;
  children?: React.ReactNode;
}> = ({still, style, children}) => {
  const t = useSeconds();
  const {card} = cardRect(useKit());
  const p = still ? 1 : prog(t, 0, K.enter + 0.1);
  return (
    <div
      style={{
        position: 'absolute',
        left: card.x,
        top: card.y,
        width: card.w,
        height: card.h,
        borderRadius: 44,
        background: C.white,
        boxSizing: 'border-box',
        boxShadow: '0 36px 64px -22px rgba(30,58,138,.36), 0 10px 0 rgba(30,58,138,.07)',
        transform: `translateY(${(1 - p) * 34}px) rotate(${Math.sin(t * 0.7) * 0.2}deg) scale(${1 + 0.008 * Math.sin(t * 0.9)})`,
        ...style,
      }}
    >
      {children}
    </div>
  );
};

export type Verdict = 'no' | 'yes';

const Glyph: React.FC<{v: Verdict; r: number; draw: number}> = ({v, r, draw}) => (
  <svg width={r * 2} height={r * 2} viewBox="-50 -50 100 100" style={{position: 'absolute', inset: 0}}>
    {v === 'no' ? (
      <>
        <path
          d="M-20 -20 L20 20"
          stroke="#fff"
          strokeWidth={13}
          strokeLinecap="round"
          pathLength={1}
          strokeDasharray={1}
          strokeDashoffset={1 - clamp01(draw * 2)}
        />
        <path
          d="M20 -20 L-20 20"
          stroke="#fff"
          strokeWidth={13}
          strokeLinecap="round"
          pathLength={1}
          strokeDasharray={1}
          strokeDashoffset={1 - clamp01(draw * 2 - 1)}
        />
      </>
    ) : (
      <path
        d="M-24 2 L-7 19 L26 -18"
        fill="none"
        stroke="#fff"
        strokeWidth={14}
        strokeLinecap="round"
        strokeLinejoin="round"
        pathLength={1}
        strokeDasharray={1}
        strokeDashoffset={1 - draw}
      />
    )}
  </svg>
);

export const Badge: React.FC<{
  at: number;
  to: Verdict;
  from?: Verdict;
  cx?: number;
  cy?: number;
  r?: number;
  ghost?: boolean;
  children?: React.ReactNode;
}> = ({at, to, from, cx, cy, r, ghost = true, children}) => {
  const t = useSeconds();
  const def = cardRect(useKit()).badge;
  const x = cx ?? def.cx;
  const y = cy ?? def.cy;
  const rad = r ?? def.r;
  const s = useSpringK(t, at);
  const col = (v: Verdict) => (v === 'no' ? C.no : C.yes);
  const shown = t >= at;

  if (!shown && !ghost) return null;
  if (!shown && from) {
    return (
      <div
        style={{
          position: 'absolute',
          left: x - rad,
          top: y - rad,
          width: rad * 2,
          height: rad * 2,
          borderRadius: rad,
          background: col(from),
          boxSizing: 'border-box',
          border: `${rad * 0.1}px solid #fff`,
          boxShadow: '0 14px 28px rgba(11,21,48,.28)',
          transform: 'rotate(-4deg)',
        }}
      >
        <Glyph v={from} r={rad} draw={1} />
      </div>
    );
  }
  if (!shown) {
    return (
      <div
        style={{
          position: 'absolute',
          left: x - rad,
          top: y - rad,
          width: rad * 2,
          height: rad * 2,
          borderRadius: rad,
          boxSizing: 'border-box',
          border: `6px dashed ${C.mute}`,
          background: '#FFFFFF',
          boxShadow: '0 8px 20px rgba(11,21,48,.14)',
        }}
      />
    );
  }

  const flip = from ? prog(t, at, 0.45) : 1;
  const face: Verdict = from && flip < 0.5 ? from : to;
  const sx = from ? Math.abs(Math.cos(flip * Math.PI)) : 1;
  const pop = from ? 1 + 0.16 * Math.sin(flip * Math.PI) : Math.min(1.15, 1.7 - 0.7 * s);
  const draw = clamp01((t - at - (from ? 0.2 : 0.08)) / 0.3);
  const rip = clamp01((t - at) / 0.55);

  return (
    <div style={{position: 'absolute', left: x - rad, top: y - rad, width: rad * 2, height: rad * 2}}>
      {rip < 1 && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            borderRadius: rad,
            border: `8px solid ${col(to)}`,
            opacity: 0.55 * (1 - rip),
            transform: `scale(${1 + rip * 0.85})`,
          }}
        />
      )}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          borderRadius: rad,
          background: col(face),
          boxSizing: 'border-box',
          border: `${rad * 0.1}px solid #fff`,
          boxShadow: '0 14px 28px rgba(11,21,48,.28)',
          opacity: from ? 1 : Math.min(1, s * 3),
          transform: `rotate(${from ? -4 : -4 + (1 - Math.min(1, s)) * -14}deg) scale(${pop}) scaleX(${sx})`,
        }}
      >
        {children && face === to ? children : <Glyph v={face} r={rad} draw={from ? clamp01(draw + 0.4) : draw} />}
      </div>
    </div>
  );
};

export const Tag: React.FC<{at?: number; n: string}> = ({at = 0, n}) => {
  const t = useSeconds();
  const {tag} = cardRect(useKit());
  const s = useSpringK(t, at);
  if (t < at) return null;
  return (
    <div
      style={{
        position: 'absolute',
        left: tag.cx - tag.r,
        top: tag.cy - tag.r,
        width: tag.r * 2,
        height: tag.r * 2,
        borderRadius: tag.r,
        background: C.royal,
        border: '7px solid #fff',
        boxSizing: 'border-box',
        boxShadow: '0 14px 28px rgba(11,21,48,.28)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        ...numeral(88, '#fff'),
        paddingBottom: 4,
        transform: `rotate(4deg) scale(${0.6 + 0.4 * Math.min(1.1, s)})`,
        opacity: Math.min(1, s * 3),
      }}
    >
      {n}
    </div>
  );
};

/** Single word rising on its spoken time; kept mounted so parent text stays one measured block. */
export const Rise: React.FC<{
  at: number;
  children: React.ReactNode;
  style?: React.CSSProperties;
  dy?: number;
  ghostOpacity?: number;
}> = ({at, children, style, dy = 24, ghostOpacity = 0}) => {
  const t = useSeconds();
  const p = prog(t, at, 0.38);
  if (t < at) {
    return <span style={{display: 'inline-block', opacity: ghostOpacity, ...style}}>{children}</span>;
  }
  const op = ghostOpacity + (1 - ghostOpacity) * p;
  return (
    <span
      style={{
        display: 'inline-block',
        opacity: op,
        transform: `translateY(${(1 - p) * dy}px)`,
        filter: `blur(${(1 - p) * 4}px)`,
        ...style,
      }}
    >
      {children}
    </span>
  );
};

/** Pill plate with block layout (inline-block words + spaces) so audit measures the whole phrase as one block. */
export const Plate: React.FC<{
  words: {w: string; at: number; hi?: boolean}[];
  size: number;
  light?: boolean;
  role?: 'cta' | 'logo' | 'decorative';
  style?: React.CSSProperties;
}> = ({words, size, light, role, style}) => {
  const t = useSeconds();
  const start = Math.min(...words.map((x) => x.at));
  const p = prog(t, start, 0.35);
  if (t < start) return null;
  return (
    <div
      {...(role ? auditRole(role) : {})}
      style={{
        position: 'absolute',
        display: 'block',
        padding: `${Math.round(size * 0.18)}px ${Math.round(size * 0.42)}px`,
        borderRadius: Math.round(size * 0.55),
        background: light ? '#fff' : C.ink,
        boxShadow: '0 18px 36px rgba(11,21,48,.35)',
        opacity: p,
        transform: `translateY(${(1 - p) * 26}px)`,
        whiteSpace: 'nowrap',
        ...head(size, light ? C.ink : '#fff'),
        ...style,
      }}
    >
      {words.map((x, i) => (
        <React.Fragment key={i}>
          {i > 0 ? ' ' : null}
          <Rise at={x.at} style={{color: light ? C.ink : x.hi ? C.sun : '#fff'}}>
            {x.w}
          </Rise>
        </React.Fragment>
      ))}
    </div>
  );
};
