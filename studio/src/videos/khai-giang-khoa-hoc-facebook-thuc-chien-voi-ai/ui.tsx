import React from 'react';
import {AbsoluteFill} from 'remotion';
import {Credit, Footage, auditRole, useKit, type AuditRole} from '../../kit';
import {fontFamily} from '../../fonts';
import {fitFontSize, useFontsLoaded, widthOf} from '../../fit';
import {C, GLASS, GLASS_STAGE, K, blink, clamp, lerp, pulse, springAt, sweepAt} from './style';

/* ================= icons ================= */
const svg = (size: number, children: React.ReactNode, vb = 24) => (
  <svg width={size} height={size} viewBox={`0 0 ${vb} ${vb}`} style={{display: 'block', flex: '0 0 auto'}}>{children}</svg>
);
const stroke = (color: string, w = 2) => ({fill: 'none', stroke: color, strokeWidth: w, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const});

export const Sparkle: React.FC<{size: number; color?: string}> = ({size, color = C.white}) =>
  svg(size, <path d="M12 1 L14.6 9.4 L23 12 L14.6 14.6 L12 23 L9.4 14.6 L1 12 L9.4 9.4 Z" fill={color} />);
export const Check: React.FC<{size: number; color?: string; w?: number}> = ({size, color = C.ink, w = 3.4}) =>
  svg(size, <path d="M4.5 12.5 L9.7 17.7 L19.5 6.8" {...stroke(color, w)} />);
export const IconPeople: React.FC<{size: number; color?: string}> = ({size, color = C.white}) =>
  svg(size, <g {...stroke(color, 1.9)}><circle cx="9" cy="8" r="3.3" /><path d="M2.8 19.5 C3.2 15.6 5.8 13.6 9 13.6 C12.2 13.6 14.8 15.6 15.2 19.5" /><circle cx="17.2" cy="9" r="2.5" /><path d="M16.8 13.8 C19.4 13.8 21 15.6 21.3 18.6" /></g>);
export const IconCoin: React.FC<{size: number; color?: string}> = ({size, color = C.white}) =>
  svg(size, <g {...stroke(color, 1.9)}><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="5.4" /><path d="M12 9.4 V14.6 M10.2 11 H13.8" /></g>);
export const IconTrend: React.FC<{size: number; color?: string}> = ({size, color = C.white}) =>
  svg(size, <g {...stroke(color, 2)}><path d="M3 20.5 H21" /><path d="M4 16.5 L9.4 11 L13 14.2 L20 6.4" /><path d="M15 6.2 H20.2 V11.4" /></g>);
export const IconPair: React.FC<{size: number; color?: string}> = ({size, color = C.white}) =>
  svg(size, <g {...stroke(color, 1.9)}><circle cx="8" cy="7.6" r="3" /><path d="M2.6 19.4 C3 15.8 5.2 13.8 8 13.8 C10.8 13.8 13 15.8 13.4 19.4" /><circle cx="16.6" cy="9.2" r="2.4" /><path d="M14.6 14.4 C15.4 14 16 13.9 16.6 13.9 C19 13.9 20.7 15.6 21 18.8" /></g>);
export const Pin: React.FC<{size: number; color?: string}> = ({size, color = C.yellow}) =>
  svg(size, <><path d="M12 2 C7.6 2 4.5 5.2 4.5 9.4 C4.5 14.6 12 22 12 22 C12 22 19.5 14.6 19.5 9.4 C19.5 5.2 16.4 2 12 2 Z" fill={color} /><circle cx="12" cy="9.4" r="3" fill={C.ink} /></>);
export const Globe: React.FC<{size: number; color?: string}> = ({size, color = 'rgba(255,255,255,.85)'}) =>
  svg(size, <g {...stroke(color, 1.8)}><circle cx="12" cy="12" r="9" /><path d="M3 12 H21 M12 3 C8.6 7 8.6 17 12 21 M12 3 C15.4 7 15.4 17 12 21" /></g>);
export const Chat: React.FC<{size: number; color?: string}> = ({size, color = C.white}) =>
  svg(size, <path d="M4 3.5 H20 A2.5 2.5 0 0 1 22.5 6 V15 A2.5 2.5 0 0 1 20 17.5 H12.8 L7.5 21.5 V17.5 H4 A2.5 2.5 0 0 1 1.5 15 V6 A2.5 2.5 0 0 1 4 3.5 Z" fill={color} />);
export const SendArrow: React.FC<{size: number; color?: string}> = ({size, color = C.ink}) =>
  svg(size, <path d="M12 19.5 V5 M5.8 11 L12 4.8 L18.2 11" {...stroke(color, 3)} />);

/* ================= credits + footage ================= */
/** Mandatory photo credit in one of two fixed slots just above the captions (shots use 0, UI photos use 1). */
export const CreditSlot: React.FC<{src: string; slot?: 0 | 1; show?: boolean}> = ({src, slot = 0, show = true}) => {
  const {content} = useKit();
  if (!show) return null;
  return <Credit src={src} style={{position: 'absolute', left: content.x, top: content.y + content.h + 6 + slot * 46, bottom: 'auto', zIndex: 5}} />;
};

const WHIP = 5 / 30;
/** Full-frame footage: slow push-in 1.0 -> 1.08, 5-frame zoom-blur whip in at the start and out at `cutAt`. */
export const Backdrop: React.FC<{
  src: string; from?: number; focus?: number; focusY?: number; scrim?: number; layerSeconds: number; t: number; cutAt?: number; slot?: 0 | 1; push?: number;
}> = ({src, from = 0, focus = 0.5, focusY = 0.5, scrim = 0.28, layerSeconds, t, cutAt, slot = 0, push = 0.08}) => {
  const dur = Math.max(0.5, Math.min(layerSeconds, cutAt ?? layerSeconds));
  const inP = K.ease(clamp(t / WHIP));
  const outP = cutAt !== undefined ? K.ease(clamp((t - (cutAt - WHIP)) / WHIP)) : 0;
  const scale = (1 + push * clamp(t / dur)) * (1 + 0.06 * (1 - inP) + 0.06 * outP);
  const blur = 12 * (1 - inP) + 12 * outP;
  return (
    <AbsoluteFill style={{overflow: 'hidden', background: C.ink}}>
      <AbsoluteFill style={{transform: `scale(${scale})`, filter: blur > 0.05 ? `blur(${blur.toFixed(2)}px)` : undefined}}>
        <Footage src={src} from={from} focus={[focus, focusY]} credit="none" />
      </AbsoluteFill>
      <AbsoluteFill style={{background: `linear-gradient(180deg, rgba(11,21,48,${scrim + 0.2}) 0%, rgba(11,21,48,${scrim}) 45%, rgba(11,21,48,${scrim + 0.3}) 100%)`}} />
      <CreditSlot src={src} slot={slot} />
    </AbsoluteFill>
  );
};

/* ================= text ================= */
/** Largest whole-px size that fits width x height (font floor enforced). */
export const useFit = (text: string, width: number, height: number, max: number, o: {weight?: number; lh?: number; wrap?: boolean} = {}): number => {
  const {floor} = useKit();
  const loaded = useFontsLoaded();
  const min = Math.ceil(floor);
  return loaded ? fitFontSize({text, maxSize: Math.max(max, min), minSize: min, width, height, weight: o.weight ?? 800, lineHeight: o.lh ?? 1.08, wrap: o.wrap ?? true}) : min;
};

const shadowText = '0 4px 30px rgba(4,9,28,.55), 0 1px 3px rgba(4,9,28,.4)';
const strip = (w: string) => w.replace(/[.,!?;:]+$/g, '');

/** Per-word mask reveal (words rise from a clipped line, stagger .05s) then ONE yellow marker swipe behind `hl`. */
export const Words: React.FC<{
  text: string; at: number; t: number; width: number; height: number; max: number; weight?: number; color?: string;
  hl?: string; hlAt?: number; align?: 'left' | 'center'; tracking?: number; role?: AuditRole; shadow?: boolean; style?: React.CSSProperties;
}> = ({text, at, t, width, height, max, weight = 900, color = C.white, hl, hlAt, align = 'left', tracking = -1.5, role, shadow = true, style}) => {
  const size = useFit(text, width, height, max, {weight, lh: 1.08});
  const lines = text.split('\n').map((l) => l.split(/\s+/).filter(Boolean));
  const flat = lines.flat();
  const hlWords = hl ? hl.split(/\s+/).filter(Boolean) : [];
  let hlStart = -1;
  if (hlWords.length) {
    for (let i = 0; i + hlWords.length <= flat.length && hlStart < 0; i++) {
      if (hlWords.every((w, k) => strip(flat[i + k]) === strip(w))) hlStart = i;
    }
  }
  const tm = hlAt ?? at + flat.length * K.stagger + 0.3;
  const m = K.ease(clamp((t - tm) / 0.3));
  let idx = 0;
  return (
    <div {...(role ? auditRole(role) : {})} style={{fontFamily, fontWeight: weight, fontSize: size, letterSpacing: tracking, lineHeight: 1.08, textAlign: align, color, width, paddingTop: '0.1em', paddingBottom: '0.1em', textShadow: shadow ? shadowText : undefined, ...style}}>
      {lines.map((ws, li) => (
        <React.Fragment key={li}>
          {li > 0 && <br />}
          {ws.map((w, wi) => {
            const i = idx++;
            const isHl = hlStart >= 0 && i >= hlStart && i < hlStart + hlWords.length;
            const p = springAt(t, at + i * K.stagger, 'calm');
            const rise = clamp(p);
            return (
              <React.Fragment key={wi}>
                {wi > 0 && ' '}
                <span style={{position: 'relative', display: 'inline-block'}}>
                  {isHl && (
                    <span style={{position: 'absolute', left: '-0.15em', right: '-0.15em', top: '0.27em', bottom: '0.1em', background: C.yellow, borderRadius: '0.14em', transform: `scaleX(${m})`, transformOrigin: '0 50%', boxShadow: '0 6px 30px rgba(255,212,0,.35)'}} />
                  )}
                  <span style={{position: 'relative', display: 'inline-block', clipPath: 'inset(0 -0.12em 0 -0.12em)', lineHeight: 1.28, margin: '-0.1em 0'}}>
                    <span style={{display: 'inline-block', transform: `translateY(${(1 - rise) * 118}%)`, opacity: clamp(rise * 3), color: isHl && m > 0.45 ? C.ink : color, textShadow: isHl && m > 0.45 ? 'none' : undefined}}>{w}</span>
                  </span>
                </span>
              </React.Fragment>
            );
          })}
        </React.Fragment>
      ))}
    </div>
  );
};

/** Typing: the whole string is always in the DOM, characters light up one by one; caret follows (and keeps blinking). */
export const Typed: React.FC<{text: string; at: number; dur: number; t: number; caret?: string | false; caretH?: number; style?: React.CSSProperties}> = ({text, at, dur, t, caret = C.yellow, caretH = 1, style}) => {
  const chars = Array.from(text.normalize('NFC'));
  const n = Math.round(chars.length * clamp((t - at) / Math.max(0.1, dur)));
  const caretEl = caret ? <span key="c" style={{display: 'inline-block', width: '0.09em', height: `${caretH}em`, marginLeft: '0.06em', marginRight: '0.02em', verticalAlign: '-0.14em', borderRadius: 3, background: caret, opacity: blink(t)}} /> : null;
  return (
    <span style={style}>
      {chars.slice(0, n).map((c, i) => <span key={i}>{c}</span>)}
      {t >= at && caretEl}
      {chars.slice(n).map((c, i) => <span key={n + i} style={{opacity: 0}}>{c}</span>)}
    </span>
  );
};

/* ================= glass ================= */
/** Frosted glass panel: inner top highlight + one diagonal light sweep (`sweep` = entrance time). Entrance wrapper must leave filter/opacity unset once settled. */
export const Glass: React.FC<{
  t: number; sweep?: number; stage?: boolean; radius?: number; style?: React.CSSProperties; inner?: React.CSSProperties; children?: React.ReactNode;
}> = ({t, sweep, stage = false, radius = 44, style, inner, children}) => {
  const s = sweep === undefined ? -1 : sweepAt(t, sweep, 0.9);
  return (
    <div style={{...(stage ? GLASS_STAGE : GLASS), borderRadius: radius, position: 'relative', ...style}}>
      <div style={{position: 'absolute', inset: 0, borderRadius: 'inherit', overflow: 'hidden', pointerEvents: 'none', zIndex: 0}}>
        <div style={{position: 'absolute', left: 0, right: 0, top: 0, height: '42%', background: 'linear-gradient(180deg, rgba(255,255,255,.16), rgba(255,255,255,0))'}} />
        {s > 0 && s < 1 && (
          <div style={{position: 'absolute', top: '-25%', bottom: '-25%', width: '24%', left: `${-30 + 160 * s}%`, transform: 'skewX(-20deg)', background: 'linear-gradient(90deg, rgba(255,255,255,0), rgba(255,255,255,.55), rgba(255,255,255,0))'}} />
        )}
      </div>
      <div style={{position: 'relative', zIndex: 1, ...inner}}>{children}</div>
    </div>
  );
};

/** Round yellow accent / ghost icon disc. */
const Disc: React.FC<{size: number; bg: string; border?: string; children?: React.ReactNode; style?: React.CSSProperties}> = ({size, bg, border = 'rgba(255,255,255,.4)', children, style}) => (
  <div style={{width: size, height: size, borderRadius: size / 2, background: bg, border: `1.5px solid ${border}`, boxSizing: 'border-box', display: 'flex', alignItems: 'center', justifyContent: 'center', flex: '0 0 auto', ...style}}>{children}</div>
);

/** Location chip with pin (glass). */
export const Chip: React.FC<{label: string; size?: number; t: number; style?: React.CSSProperties}> = ({label, size = 52, t, style}) => (
  <Glass t={t} radius={size} style={{display: 'inline-block', ...style}} inner={{display: 'flex', alignItems: 'center', gap: 14, padding: `${size * 0.22}px ${size * 0.6}px ${size * 0.22}px ${size * 0.4}px`}}>
    <Pin size={size * 0.92} />
    <span style={{fontFamily, fontSize: size, fontWeight: 800, color: C.white, lineHeight: 1.2, whiteSpace: 'nowrap', letterSpacing: -0.5}}>{label}</span>
  </Glass>
);

/* ================= AI chat ================= */
export const AiChat: React.FC<{text: string; width: number; t: number; typeFrom: number; typeTo: number}> = ({text, width, t, typeFrom, typeTo}) => (
  <Glass t={t} sweep={Math.max(0, typeFrom - 0.1)} radius={48} style={{width, padding: '28px 30px'}} inner={{display: 'flex', alignItems: 'center', gap: 22}}>
    <Disc size={88} bg={`linear-gradient(145deg, ${C.blue2}, ${C.blue})`} border="rgba(255,255,255,.5)"><Sparkle size={46} /></Disc>
    <div style={{flex: 1, fontFamily, fontSize: 54, fontWeight: 800, color: C.white, lineHeight: 1.2, letterSpacing: -0.5, minHeight: 130, display: 'flex', alignItems: 'center'}}>
      <div><Typed text={text} at={typeFrom} dur={typeTo - typeFrom} t={t} /></div>
    </div>
    <Disc size={76} bg={C.yellow} border={C.yellow}><SendArrow size={42} /></Disc>
  </Glass>
);

/* ================= Facebook post card ================= */
const POST_COPY = 'Hàng mới về, nhắn shop để được tư vấn nhé!';
const COPY_H = 134;
const BTN_H = 104;
/** Large, realistic-but-simple sponsored post on glass. `collapse` 0..1 folds copy + button + photo into a header strip. */
/** Height of an expanded post card for a given photo height. */
export const postH = (photoH: number) => 28 + 88 + COPY_H + 22 + photoH + (BTN_H + 22) + 28;
/** Centre of the "Quảng cáo bài viết" button inside an expanded card. */
export const btnCenterY = (photoH: number) => 28 + 88 + COPY_H + 22 + photoH + 22 + BTN_H / 2;
export const PostCard: React.FC<{
  photo: string; width: number; photoH: number; t: number; sweep?: number; collapse?: number; collapsedPhotoH?: number;
  pressT?: number; photoNode?: React.ReactNode; stage?: boolean; photoFrom?: number;
}> = ({photo, width, photoH, t, sweep, collapse = 0, collapsedPhotoH = 150, pressT, photoNode, stage = false, photoFrom = 0}) => {
  const c = K.ease(clamp(collapse));
  const fade = 1 - clamp(collapse * 12);
  const press = pressT === undefined ? 0 : clamp(pressT / 0.1) * (1 - clamp((pressT - 0.1) / 0.25));
  const ripple = pressT === undefined ? 0 : clamp((pressT - 0.05) / 0.6);
  const collapsing = collapse > 0;
  return (
    <Glass t={t} sweep={sweep} stage={stage} radius={48} style={{width, padding: 28}}>
      <div style={{display: 'flex', alignItems: 'center', gap: 20}}>
        <Disc size={88} bg={`linear-gradient(145deg, ${C.blue2}, ${C.blue})`} border="rgba(255,255,255,.55)">
          <span style={{fontFamily, fontSize: 44, fontWeight: 900, color: C.white}}>S</span>
        </Disc>
        <div style={{flex: 1, minWidth: 0}}>
          <div style={{fontFamily, fontSize: 44, fontWeight: 800, color: C.white, lineHeight: 1.25, letterSpacing: -0.4}}>Shop của bạn</div>
          <div style={{display: 'flex', alignItems: 'center', gap: 8, fontFamily, fontSize: 34, fontWeight: 600, color: 'rgba(255,255,255,.88)', lineHeight: 1.3}}>
            <span>Được tài trợ ·</span><Globe size={32} />
          </div>
        </div>
      </div>
      <div style={{height: collapsing ? lerp(COPY_H, 0, c) : COPY_H, opacity: fade, overflow: collapsing ? 'hidden' : undefined}}>
        <div style={{fontFamily, fontSize: 42, fontWeight: 700, color: C.white, lineHeight: 1.3, paddingTop: 20, letterSpacing: -0.3}}>{POST_COPY}</div>
      </div>
      <div style={{marginTop: collapsing ? lerp(22, 20, c) : 22, height: collapsing ? lerp(photoH, collapsedPhotoH, c) : photoH, borderRadius: 32, overflow: 'hidden', position: 'relative', boxShadow: '0 14px 36px rgba(4,9,28,.35)'}}>
        {photoNode ?? <Footage src={photo} from={photoFrom} focus={[0.5, 0.5]} credit="none" style={{transform: `scale(${1 + 0.05 * clamp(t / 6)})`}} />}
        <div style={{position: 'absolute', inset: 0, borderRadius: 32, boxShadow: 'inset 0 0 0 1.5px rgba(255,255,255,.35)', pointerEvents: 'none'}} />
      </div>
      <div style={{height: collapsing ? lerp(BTN_H + 22, 0, c) : BTN_H + 22, opacity: fade, overflow: collapsing ? 'hidden' : undefined}}>
        <div style={{marginTop: 22, position: 'relative'}}>
          <div style={{
            height: BTN_H, borderRadius: 32, display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily, fontSize: 46, fontWeight: 800, color: C.white, letterSpacing: -0.4,
            background: press > 0 ? `linear-gradient(180deg, #4B9BFF, ${C.fb})` : `linear-gradient(180deg, #3B8CFF, #1668E3)`,
            transform: `scale(${1 - 0.05 * press})`, boxShadow: `0 ${14 - 8 * press}px 30px rgba(24,119,242,.5), inset 0 1.5px 0 rgba(255,255,255,.5)`,
          }}>Quảng cáo bài viết</div>
          {ripple > 0 && ripple < 1 && (
            <div style={{position: 'absolute', left: '50%', top: BTN_H / 2, width: 120, height: 120, marginLeft: -60, marginTop: -60, borderRadius: 60, border: '5px solid rgba(255,255,255,.85)', transform: `scale(${1 + ripple * 5})`, opacity: (1 - ripple) * 0.9}} />
          )}
        </div>
      </div>
    </Glass>
  );
};

/* ================= the three signature fields ================= */
export type FieldKind = 'people' | 'coin' | 'trend';
const ICONS: Record<FieldKind, React.FC<{size: number; color?: string}>> = {people: IconPeople, coin: IconCoin, trend: IconTrend};

/** Tall glass row: icon disc, label + blinking caret; glow = pulsing yellow outline; filled = yellow sweep, check pops in, answer types in. */
export const FieldRow: React.FC<{
  label: string; answer?: string; kind: FieldKind; width: number; t: number; height?: number; tGlow?: number; tFill?: number; sweep?: number; stage?: boolean;
}> = ({label, answer, kind, width, t, height = 150, tGlow, tFill, sweep, stage}) => {
  const Icon = ICONS[kind];
  const glowing = tGlow !== undefined && t >= tGlow && !(tFill !== undefined && t >= tFill);
  const filling = tFill !== undefined && t >= tFill;
  const f = filling ? t - (tFill as number) : 0;
  const swp = K.ease(clamp(f / 0.45));
  const checkP = springAt(t, (tFill ?? 1e9) + 0.12, 'snap');
  const labelOut = clamp(f / 0.18);
  const pl = glowing ? pulse(t - (tGlow as number), 0.9) : 0;
  const tw = width - 36 - 92 - 24 - 24 - 90 - 30;
  const size = useFit(label, tw, height - 40, 58, {weight: 800, lh: 1.2, wrap: false});
  const ansSize = useFit(answer ?? label, tw, height - 40, 58, {weight: 900, lh: 1.2, wrap: false});
  const glowShadow = glowing ? `0 0 0 ${6 + 8 * pl}px rgba(255,212,0,${0.2 + 0.22 * pl}), 0 0 ${30 + 30 * pl}px rgba(255,212,0,${0.35 + 0.3 * pl})` : undefined;
  return (
    <Glass
      t={t} sweep={sweep} stage={stage} radius={44}
      style={{
        width, height, boxShadow: glowShadow ? `${glowShadow}, ${GLASS_SHADOW}` : GLASS_SHADOW,
        border: glowing || filling ? `3px solid ${C.yellow}` : '1.5px solid rgba(255,255,255,.45)',
      }}
      inner={{height: '100%'}}
    >
      {filling && (
        <div style={{position: 'absolute', left: 0, top: 0, bottom: 0, right: 0, borderRadius: 41, overflow: 'hidden', zIndex: -1, pointerEvents: 'none'}}>
          <div style={{position: 'absolute', inset: 0, background: `linear-gradient(90deg, ${C.yellow} 0%, rgba(255,212,0,.92) 52%, rgba(255,212,0,0) 100%)`, clipPath: `inset(0 ${(1 - swp) * 100}% 0 0)`}} />
        </div>
      )}
      <div style={{display: 'flex', alignItems: 'center', height: '100%', padding: '0 30px 0 24px', gap: 24}}>
        <Disc size={92} bg={filling ? C.ink : 'rgba(255,255,255,.16)'} border={filling ? C.ink : 'rgba(255,255,255,.45)'}>
          <Icon size={54} color={filling ? C.yellow : C.white} />
        </Disc>
        <div style={{position: 'relative', flex: 1, height: height - 40}}>
          <div style={{position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', fontFamily, fontSize: size, fontWeight: 800, color: C.white, whiteSpace: 'nowrap', letterSpacing: -0.5, opacity: 1 - labelOut, transform: `translateY(${-labelOut * 24}px)`}}>
            <span>{label}</span>
            <span style={{display: 'inline-block', width: 6, height: size * 1.05, marginLeft: 10, borderRadius: 3, background: C.yellow, opacity: blink(t)}} />
          </div>
          {answer && filling && (
            <div style={{position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', fontFamily, fontSize: ansSize, fontWeight: 900, color: C.ink, whiteSpace: 'nowrap', letterSpacing: -0.5}}>
              <Typed text={answer} at={(tFill as number) + 0.18} dur={0.4} t={t} caret={C.ink} />
            </div>
          )}
        </div>
        <Disc size={90} bg={filling ? C.yellow : 'rgba(255,255,255,.08)'} border={filling ? C.yellow : 'rgba(255,255,255,.4)'} style={{transform: `scale(${filling ? checkP : 1})`, boxShadow: filling ? '0 8px 24px rgba(255,212,0,.5)' : undefined}}>
          {filling && <Check size={52} />}
        </Disc>
      </div>
    </Glass>
  );
};
const GLASS_SHADOW = '0 30px 70px rgba(4,9,28,.45), 0 6px 18px rgba(4,9,28,.25), inset 0 1.5px 0 rgba(255,255,255,.55)';

/* ================= -35% seal ================= */
const starburst = (cx: number, cy: number, r1: number, r2: number, n: number) =>
  Array.from({length: n * 2}, (_, i) => {
    const a = (Math.PI * i) / n - Math.PI / 2;
    const r = i % 2 === 0 ? r1 : r2;
    return `${(cx + Math.cos(a) * r).toFixed(1)},${(cy + Math.sin(a) * r).toFixed(1)}`;
  }).join(' ');

/** Yellow starburst seal; burst rays radiate from the hit (`burst` 0..1). */
export const Seal: React.FC<{size: number; big: string; small: string; burst: number}> = ({size, big, small, burst}) => {
  const R = size / 2;
  const box = size * 1.9;
  return (
    <div style={{position: 'relative', width: size, height: size}}>
      <svg width={box} height={box} viewBox={`${-box / 2} ${-box / 2} ${box} ${box}`} style={{position: 'absolute', left: -(box - size) / 2, top: -(box - size) / 2, overflow: 'visible', pointerEvents: 'none'}}>
        {burst > 0 && burst < 1 && Array.from({length: 16}, (_, i) => {
          const a = (Math.PI * 2 * i) / 16 + 0.1;
          const r0 = R * (1.05 + 0.5 * burst);
          const r1 = r0 + R * 0.34 * (1 - burst * 0.5);
          return <line key={i} x1={Math.cos(a) * r0} y1={Math.sin(a) * r0} x2={Math.cos(a) * r1} y2={Math.sin(a) * r1} stroke={i % 2 ? C.white : C.yellow} strokeWidth={12 * (1 - burst)} strokeLinecap="round" opacity={1 - burst} />;
        })}
      </svg>
      <svg width={size} height={size} viewBox={`${-R} ${-R} ${size} ${size}`} style={{position: 'absolute', inset: 0, overflow: 'visible', filter: 'drop-shadow(0 24px 40px rgba(4,9,28,.55))'}}>
        <defs>
          <radialGradient id="sealg" cx="35%" cy="28%" r="85%"><stop offset="0%" stopColor="#FFF08A" /><stop offset="45%" stopColor={C.yellow} /><stop offset="100%" stopColor="#F2AE00" /></radialGradient>
        </defs>
        <polygon points={starburst(0, 0, R, R * 0.88, 22)} fill="url(#sealg)" />
        <circle r={R * 0.8} fill="none" stroke={C.ink} strokeWidth={5} strokeDasharray="2 12" strokeLinecap="round" opacity={0.55} />
        <circle r={R * 0.7} fill="none" stroke="rgba(255,255,255,.55)" strokeWidth={3} />
      </svg>
      <div style={{position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center'}}>
        <div {...auditRole('cta')} style={{fontFamily, color: C.ink, textAlign: 'center'}}>
          <span style={{fontSize: size * 0.3, fontWeight: 900, lineHeight: 1.3, letterSpacing: -3}}>{big}</span>
          <br />
          <span style={{fontSize: size * 0.115, fontWeight: 900, lineHeight: 1.3}}>{small}</span>
        </div>
      </div>
    </div>
  );
};

/* ================= odometer (digits roll in) ================= */
const ODO_CSS = `.odo{position:relative;display:inline-block;height:1.3em;overflow:hidden;text-align:center;line-height:1.3em;vertical-align:top}
.odo::after{content:attr(data-tape);white-space:pre;position:absolute;left:0;right:0;top:0;text-align:center;line-height:1.3em;transform:translateY(var(--ty));display:var(--tape);color:var(--tc)}`;
const TAPE = Array.from({length: 30}, (_, i) => String(i % 10)).join('\n');
/** Digits roll up a tape of 0-9 and land on the real digit (the DOM text is always the real number). */
export const Odometer: React.FC<{text: string; at: number; t: number; width: number; max: number; color: string}> = ({text, at, t, width, max, color}) => {
  const {floor} = useKit();
  const chars = Array.from(text);
  const loaded = useFontsLoaded();
  const digits = chars.filter((c) => /\d/.test(c)).length;
  const spaces = chars.length - digits;
  const widthsAt = (sz: number) => ({
    cell: Math.max(...'0123456789'.split('').map((d) => widthOf(d, sz, 900))),
    space: widthOf(' ', sz, 900),
  });
  let size = Math.ceil(floor);
  if (loaded) {
    for (size = Math.floor(max); size > Math.ceil(floor); size--) {
      const w = widthsAt(size);
      if (digits * w.cell + spaces * w.space <= width) break;
    }
  }
  const wd = loaded ? widthsAt(size) : {cell: size * 0.62, space: size * 0.3};
  let di = 0;
  return (
    <div style={{fontFamily, fontWeight: 900, fontSize: size, color, whiteSpace: 'nowrap', lineHeight: 1.3, height: '1.3em'}}>
      <style>{ODO_CSS}</style>
      {chars.map((ch, i) => {
        if (!/\d/.test(ch)) return <span key={i} style={{display: 'inline-block', width: wd.space}}>{ch}</span>;
        const k = di++;
        const d = Number(ch);
        const p = K.ease(clamp((t - at - k * 0.07) / 0.75));
        const rolling = p < 1 && t >= at;
        const ty = -((20 + d) * 1.3) * p; // em: two full cycles, then the real digit
        return (
          <span key={i} className="odo" data-tape={TAPE} style={{width: wd.cell, ['--ty' as string]: `${ty}em`, ['--tape' as string]: rolling ? 'block' : 'none', ['--tc' as string]: color, color: rolling ? 'transparent' : color, opacity: t >= at ? 1 : 0, filter: rolling ? `blur(${((1 - p) * 3).toFixed(2)}px)` : undefined}}>{ch}</span>
        );
      })}
    </div>
  );
};
