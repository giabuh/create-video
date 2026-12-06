import React from 'react';
import {fontFamily, headingFamily} from '../../fonts';
import {Footage, auditRole, enterAt, exitAt, useSeconds} from '../../kit';
import {C, K, POST_H, POST_W, RADIUS, SHADOW, T, clamp01, useSpringK, type Pose} from './style';

/** Flat paper ground with one faint dot grid (the video's one texture). */
export const Stage: React.FC<{dark?: boolean; children?: React.ReactNode}> = ({dark, children}) => (
  <div style={{position: 'absolute', inset: 0, overflow: 'hidden', background: dark ? C.ink : C.paper, fontFamily}}>
    <svg width="100%" height="100%" style={{position: 'absolute', inset: 0}}>
      <defs>
        <pattern id="kgl-dots" width="48" height="48" patternUnits="userSpaceOnUse">
          <circle cx="24" cy="24" r="2" fill={dark ? '#FFFFFF' : C.ink} fillOpacity={dark ? 0.06 : 0.05} />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill="url(#kgl-dots)" />
    </svg>
    {children}
  </div>
);

/** The one card style. */
export const Card: React.FC<{style?: React.CSSProperties; children?: React.ReactNode}> = ({style, children}) => (
  <div style={{background: C.card, borderRadius: RADIUS, border: `1.5px solid ${C.line}`, boxShadow: SHADOW, padding: 40, boxSizing: 'border-box', color: C.ink, fontFamily, ...style}}>
    {children}
  </div>
);

export const Eyebrow: React.FC<{text: string; color?: string; style?: React.CSSProperties}> = ({text, color = C.muted, style}) => (
  <div style={{...T.eyebrow, color, fontFamily, ...style}}>{text}</div>
);

/** Fades its children out over the scene's last `fade` s so nothing pops off at the cut (the post stays outside). */
export const Out: React.FC<{dur: number; fade?: number; children?: React.ReactNode}> = ({dur, fade = 0.3, children}) => {
  const t = useSeconds();
  return <div style={{position: 'absolute', inset: 0, opacity: exitAt(t, dur, K, fade)}}>{children}</div>;
};

/** Rise-and-fade entrance at `at` (cards, lines). Renders nothing before `at`. */
export const Rise: React.FC<{at: number; dy?: number; style?: React.CSSProperties; children?: React.ReactNode}> = ({at, dy = 28, style, children}) => {
  const t = useSeconds();
  if (t < at) return null;
  const p = enterAt(t, at, K);
  return <div style={{opacity: p, transform: `translateY(${(1 - p) * dy}px)`, ...style}}>{children}</div>;
};

/** Spring scale-in at `at` (stamps, numerals). */
export const Pop: React.FC<{at: number; from?: number; style?: React.CSSProperties; children?: React.ReactNode}> = ({at, from = 0.92, style, children}) => {
  const t = useSeconds();
  const s = useSpringK(t, at);
  if (t < at) return null;
  return <div style={{opacity: clamp01(s * 3), transform: `scale(${from + (1 - from) * s})`, ...style}}>{children}</div>;
};

/** Yellow marker sweep behind a word, drawn from `at`. */
export const Mark: React.FC<{at: number; children: React.ReactNode}> = ({at, children}) => {
  const t = useSeconds();
  const p = enterAt(t, at, K, 0.35);
  return (
    <span style={{position: 'relative', display: 'inline-block', whiteSpace: 'nowrap'}}>
      <span style={{position: 'absolute', left: -6, right: -6, bottom: '0.08em', height: '0.42em', background: C.sun, transformOrigin: '0 50%', transform: `scaleX(${p})`, borderRadius: 6}} />
      <span style={{position: 'relative'}}>{children}</span>
    </span>
  );
};

export type PostState = {
  photo: string;
  text: string;
  /** Visible like count (people who reacted). */
  likes?: number;
  /** Message chip: 0 = red "0 tin nhắn", >0 = green "Có tin nhắn mới" (never a made-up count). */
  msgs?: number;
  /** Replace the chip by the yellow "Nhắn tin" CTA button (last scene). */
  cta?: string;
  /** 0..1: how much the text lines are dimmed to a skeleton (AI writing scene). */
  draft?: number;
  /** Extra layer drawn on top of the card (stamps, step pins). */
  over?: React.ReactNode;
};

const Avatar: React.FC = () => (
  <div style={{width: 64, height: 64, borderRadius: 32, background: C.navy, color: C.card, display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, fontSize: 30, flex: 'none'}}>S</div>
);

const Chip: React.FC<{msgs: number}> = ({msgs}) => (
  <div style={{display: 'flex', alignItems: 'center', gap: 10, padding: '8px 18px', borderRadius: 999, background: msgs > 0 ? 'rgba(31,157,85,.12)' : 'rgba(229,72,77,.10)', color: msgs > 0 ? C.ok : C.no, ...T.small}}>
    <svg width={30} height={30} viewBox="0 0 24 24">
      <path d="M12 3C6.5 3 2 7 2 12c0 2.6 1.2 4.9 3.2 6.5V22l3.2-1.8c1.1.3 2.3.5 3.6.5 5.5 0 10-4 10-9s-4.5-9-10-9z" fill="currentColor" />
    </svg>
    {msgs > 0 ? 'Có tin nhắn mới' : '0 tin nhắn'}
  </div>
);

/** The seller's post (native POST_W x POST_H). An illustrative mock: tagged decorative (voice + captions carry its meaning). */
export const Post: React.FC<PostState> = ({photo, text, likes = 3, msgs = 0, cta, draft = 0, over}) => (
  <div {...auditRole('decorative')} style={{position: 'relative', width: POST_W, height: POST_H, background: C.card, borderRadius: RADIUS, border: `1.5px solid ${C.line}`, boxShadow: SHADOW, fontFamily, color: C.ink, overflow: 'hidden', display: 'flex', flexDirection: 'column'}}>
    <div style={{display: 'flex', alignItems: 'center', gap: 18, padding: '28px 32px 16px'}}>
      <Avatar />
      <div>
        <div style={{fontSize: 30, fontWeight: 800, lineHeight: 1.2}}>Shop của bạn</div>
        <div style={{fontSize: 24, fontWeight: 600, color: C.muted, lineHeight: 1.3}}>Vừa xong · Công khai</div>
      </div>
    </div>
    <div style={{position: 'relative', padding: '0 32px 20px', height: 108, boxSizing: 'content-box'}}>
      <div style={{fontSize: 30, fontWeight: 600, lineHeight: 1.4, opacity: 1 - draft, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden'}}>{text}</div>
      {draft > 0 ? (
        <div style={{position: 'absolute', left: 32, right: 32, top: 6, opacity: draft}}>
          {[0.92, 0.6].map((w, i) => (
            <div key={i} style={{height: 26, width: `${w * 100}%`, borderRadius: 13, background: 'rgba(11,21,48,.08)', marginBottom: 16}} />
          ))}
        </div>
      ) : null}
    </div>
    <div style={{position: 'relative', margin: '0 32px', height: 360, borderRadius: 18, overflow: 'hidden'}}>
      <Footage src={photo} focus={[0.5, 0.62]} credit="none" />
    </div>
    <div style={{display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '20px 32px 24px', marginTop: 'auto'}}>
      <div style={{display: 'flex', alignItems: 'center', gap: 10, ...T.small, color: C.muted}}>
        <div style={{width: 34, height: 34, borderRadius: 17, background: C.fb, display: 'flex', alignItems: 'center', justifyContent: 'center'}}>
          <svg width={20} height={20} viewBox="0 0 24 24">
            <path d="M2 21h4V9H2v12zM23 10c0-1.1-.9-2-2-2h-6.3l1-4.6v-.3c0-.4-.2-.8-.4-1.1L14.2 1 7.6 7.6C7.2 8 7 8.5 7 9v10c0 1.1.9 2 2 2h9c.8 0 1.5-.5 1.8-1.2l3-7.1c.1-.2.2-.5.2-.7v-2z" fill="#fff" />
          </svg>
        </div>
        {likes}
      </div>
      {cta ? (
        <div style={{padding: '12px 30px', borderRadius: 999, background: C.sun, color: C.ink, fontSize: 32, fontWeight: 800}}>{cta}</div>
      ) : (
        <Chip msgs={msgs} />
      )}
    </div>
    {over}
  </div>
);

/** Places the Post's centre at a pose. */
export const PostAt: React.FC<{pose: Pose; state: PostState; opacity?: number}> = ({pose, state, opacity = 1}) => (
  <div
    style={{
      position: 'absolute',
      left: pose.x - POST_W / 2,
      top: pose.y - POST_H / 2,
      width: POST_W,
      height: POST_H,
      transform: `scale(${pose.s}) rotate(${pose.r ?? 0}deg)`,
      transformOrigin: '50% 50%',
      opacity,
    }}
  >
    <Post {...state} />
  </div>
);

/** Desk calendar page showing `month` (big numeral) with a small "THÁNG" header. `flip` 0..1 = page flip progress. */
export const Calendar: React.FC<{month: string; size?: number; flip?: number; style?: React.CSSProperties}> = ({month, size = 360, flip = 1, style}) => (
  <div style={{width: size, height: size * 1.08, perspective: 1600, ...style}}>
    <div style={{width: '100%', height: '100%', background: C.card, borderRadius: RADIUS, border: `1.5px solid ${C.line}`, boxShadow: SHADOW, overflow: 'hidden', display: 'flex', flexDirection: 'column', fontFamily}}>
      <div style={{height: size * 0.24, background: C.navy, color: C.card, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: size * 0.1, fontWeight: 800, letterSpacing: '0.16em'}}>THÁNG</div>
      <div style={{flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', transformOrigin: '50% 0%', transform: `rotateX(${(1 - flip) * -90}deg)`, opacity: flip > 0.02 ? 1 : 0}}>
        <span style={{fontFamily: headingFamily, fontWeight: 900, fontSize: size * 0.62, lineHeight: 1, color: C.ink}}>{month}</span>
      </div>
    </div>
  </div>
);

/** Shared geometry for scenes 3-4 (Ring -> Breakout): friends on a small ring round the post, buyers on a wide band outside. */
export const RING = {cx: 960, cy: 475, r: 285};
export const FRIENDS = Array.from({length: 7}, (_, i) => {
  const a = -Math.PI / 2 + (i * 2 * Math.PI) / 7;
  return {x: RING.cx + RING.r * Math.cos(a), y: RING.cy + RING.r * Math.sin(a)};
});
export const BUYERS = Array.from({length: 30}, (_, i) => {
  const a = (i * 2 * Math.PI) / 30 + (i % 2) * 0.09;
  const rx = 640 + (i % 3) * 90;
  const ry = 330 + (i % 3) * 25;
  return {x: RING.cx + rx * Math.cos(a), y: RING.cy + ry * Math.sin(a)};
}).filter((p) => p.x > 130 && p.x < 1790 && p.y > 90 && p.y < 860);

/** A person dot (head + shoulders). `lit` 0..1 fades from grey to navy with a yellow ring. */
export const Person: React.FC<{x: number; y: number; size?: number; lit?: number; opacity?: number}> = ({x, y, size = 64, lit = 0, opacity = 1}) => (
  <div style={{position: 'absolute', left: x - size / 2, top: y - size / 2, width: size, height: size, borderRadius: size / 2, background: lit > 0.5 ? C.navy : '#C9CDD6', boxShadow: lit > 0 ? `0 0 0 ${6 * lit}px ${C.sun}` : 'none', opacity, overflow: 'hidden'}}>
    <div style={{position: 'absolute', left: '32%', top: '18%', width: '36%', height: '36%', borderRadius: '50%', background: '#fff', opacity: 0.9}} />
    <div style={{position: 'absolute', left: '18%', top: '60%', width: '64%', height: '60%', borderRadius: '50%', background: '#fff', opacity: 0.9}} />
  </div>
);
