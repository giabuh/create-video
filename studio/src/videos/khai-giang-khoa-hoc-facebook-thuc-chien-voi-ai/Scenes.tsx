import React from 'react';
import {AbsoluteFill, Img, staticFile} from 'remotion';
import {Content, Footage, auditRole, itemTime, itemsAtShape, useKit, useSeconds} from '../../kit';
import {media, text, z, type MotionProps} from '../../motion/schema';
import {fontFamily} from '../../fonts';
import {C, K, clamp, lerp, pulse, rise, slam, springAt, stageBg} from './style';
import {Check, Chat, Chip, CreditSlot, FieldRow, Glass, IconPair, Odometer, PostCard, Seal, Sparkle, Words, btnCenterY, postH, useFit} from './ui';

/** Staggered row geometry shared by the three signature fields: [x offset, width, enter dx]. */
const FIELD_GEOM = (w: number): [number, number, number][] => [[0, w - 75, -240], [75, w - 75, 240], [30, w - 30 - 15, 0]];

/* ---------- myth: post card centered, finger presses the button, messages start then freeze ---------- */
export const MythSchema = z.object({
  photo: media('Ảnh trong bài'),
  flow: text('Chuỗi hiểu lầm'),
  label: text('Nhãn'),
  ...itemsAtShape,
});
export const Myth: React.FC<MotionProps<typeof MythSchema>> = ({photo, flow, label, itemTimes}) => {
  const t = useSeconds();
  const {content} = useKit();
  const tFlow = itemTime(itemTimes, 0, 0.1);
  const tPress = itemTime(itemTimes, 1, 2.3);
  const tMsg = itemTime(itemTimes, 2, 3);
  const tLabel = itemTime(itemTimes, 3, 3.1);
  const photoH = 200;
  const cw = content.w - 40;
  const cardTop = 350;
  const ap = K.ease(clamp((t - (tPress - 0.5)) / 0.5));
  const dotOut = clamp((t - (tPress + 0.45)) / 0.18);
  const bubble = (i: number, left: boolean, w: number, dashed: boolean) => {
    const frozen = t > tMsg + 0.9;
    return (
      <div key={i} style={{...rise(t, tMsg + i * 0.26, {dy: 40, tilt: 20, kind: 'snap'}), alignSelf: left ? 'flex-start' : 'flex-end'}}>
        <Glass t={t} radius={40} style={{width: w, height: 76, border: dashed ? '2.5px dashed rgba(255,255,255,.85)' : undefined}} inner={{display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 14, height: '100%'}}>
          {[0, 1, 2].map((d) => (
            <span key={d} style={{width: 16, height: 16, borderRadius: 8, background: C.white, opacity: frozen ? 0.55 : 0.35 + 0.65 * Math.abs(Math.sin(t * 5 - d * 0.7))}} />
          ))}
        </Glass>
      </div>
    );
  };
  const lab = springAt(t, tLabel, 'slam');
  return (
    <AbsoluteFill>
      <Content>
        <div style={{position: 'absolute', left: 0, top: 0}}>
          <Words text={flow} at={tFlow} t={t} width={content.w} height={330} max={104} hl="khách" hlAt={tMsg + 0.1} />
        </div>
        <div style={{position: 'absolute', left: 20, top: cardTop, ...rise(t, 0.1, {dy: 120, tilt: 12})}}>
          <PostCard photo={photo} width={cw} photoH={photoH} t={t} sweep={0.2} pressT={t >= tPress ? t - tPress : undefined} />
          <div style={{position: 'absolute', left: cw / 2 + (1 - ap) * 190 - 48, top: btnCenterY(photoH) + (1 - ap) * 170 - 48, width: 96, height: 96, borderRadius: 48, background: 'rgba(255,255,255,.35)', border: '4px solid rgba(255,255,255,.95)', boxShadow: '0 12px 30px rgba(4,9,28,.4)', opacity: ap * (1 - dotOut), transform: `scale(${1 - 0.18 * clamp((t - tPress + 0.05) / 0.1) * (1 - clamp((t - tPress - 0.1) / 0.25)) + 0.08 * dotOut})`}} />
        </div>
        <div {...auditRole('decorative')} style={{position: 'absolute', right: 8, top: cardTop - 58, transform: `rotate(-4deg) scale(${lerp(1.5, 1, clamp(lab))})`, opacity: clamp(lab * 4), transformOrigin: '100% 100%'}}>
          <Glass t={t} sweep={tLabel} radius={36} style={{border: `2.5px solid ${C.yellow}`}} inner={{display: 'flex', alignItems: 'center', gap: 14, padding: '10px 32px 10px 22px'}}>
            <Sparkle size={40} color={C.yellow} />
            <span style={{fontFamily, fontSize: 58, fontWeight: 900, color: C.yellow, letterSpacing: -1, lineHeight: 1.2}}>{label}</span>
          </Glass>
        </div>
        <div style={{position: 'absolute', left: 20, right: 20, bottom: 0, display: 'flex', flexDirection: 'column', gap: 12}}>
          <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center'}}>
            {bubble(0, true, 210, false)}
            {bubble(1, false, 170, false)}
            {bubble(2, true, 210, true)}
          </div>
        </div>
      </Content>
      <CreditSlot src={photo} slot={1} />
    </AbsoluteFill>
  );
};

/* ---------- truth: full-stage gradient, the post folds up, three tall fields pop on the spoken words ---------- */
export const TruthSchema = z.object({
  photo: media('Ảnh trong bài'),
  fields: z.array(z.string()).length(3).meta({title: 'Ba ô trống', ui: 'lines'}),
  note: text('Dòng chốt'),
  ...itemsAtShape,
});
export const Truth: React.FC<MotionProps<typeof TruthSchema>> = ({photo, fields, note, itemTimes}) => {
  const t = useSeconds();
  const {content} = useKit();
  const tn = itemTime(itemTimes, 3, 4.4);
  const collapse = clamp((t - 1.35) / 0.6);
  const geom = FIELD_GEOM(content.w);
  const compactH = 28 + 88 + 20 + 150 + 28;
  const rowsTop = compactH + 36;
  const kinds = ['people', 'coin', 'trend'] as const;
  return (
    <AbsoluteFill style={stageBg(t)}>
      <Content>
        <div style={{position: 'absolute', left: 20, top: 0, ...rise(t, 0.05, {dy: 120, tilt: 12})}}>
          <PostCard photo={photo} width={content.w - 40} photoH={330} t={t} sweep={0.15} collapse={collapse} collapsedPhotoH={150} stage />
        </div>
        {fields.map((f, i) => {
          const at = itemTime(itemTimes, i, 1.9 + i * 0.5);
          return (
            <div key={i} style={{position: 'absolute', left: geom[i][0], top: rowsTop + i * (150 + 26), ...rise(t, at, {dx: geom[i][2], dy: geom[i][2] === 0 ? 150 : 0, tilt: 10, kind: 'soft'})}}>
              <FieldRow label={f} kind={kinds[i]} width={geom[i][1]} t={t} sweep={at + 0.1} stage />
            </div>
          );
        })}
        <div {...auditRole('decorative')} style={{position: 'absolute', left: 0, top: rowsTop + 3 * 150 + 2 * 26 + 38}}>
          <Words text={note} at={tn} t={t} width={content.w} height={150} max={140} hl={note.split(' ').pop()} role="decorative" shadow={false} />
        </div>
      </Content>
      <CreditSlot src={photo} slot={0} show />
    </AbsoluteFill>
  );
};

/* ---------- stakes: fields stacked right, headline lower-left, all glow together ---------- */
export const StakesSchema = z.object({
  title: text('Dòng chính'),
  fields: z.array(z.string()).length(3).meta({title: 'Ba ô', ui: 'lines'}),
  ...itemsAtShape,
});
export const Stakes: React.FC<MotionProps<typeof StakesSchema>> = ({title, fields, itemTimes}) => {
  const t = useSeconds();
  const {content} = useKit();
  const ta = itemTime(itemTimes, 0, 0.05);
  const tg = itemTime(itemTimes, 1, 0.7);
  const kinds = ['people', 'coin', 'trend'] as const;
  const widths = [770, 735, 770];
  return (
    <AbsoluteFill>
      <Content>
        {fields.map((f, i) => (
          <div key={i} style={{position: 'absolute', right: 0, top: i * (140 + 22), ...rise(t, 0.08 + i * 0.09, {dx: 260, dy: 0, tilt: 10})}}>
            <FieldRow label={f} kind={kinds[i]} width={widths[i]} height={140} t={t} tGlow={tg + i * 0.06} sweep={0.15 + i * 0.09} />
          </div>
        ))}
        <div style={{position: 'absolute', left: 0, bottom: 0}}>
          <Words text={title} at={ta} t={t} width={content.w} height={420} max={140} hl="khách" role="cta" />
        </div>
      </Content>
    </AbsoluteFill>
  );
};

/* ---------- help: course headline on top, AI writes, three fields fill as a lower-third stack ---------- */
export const HelpSchema = z.object({
  course: text('Tên lớp'),
  fields: z.array(z.string()).length(3).meta({title: 'Ba ô (câu hỏi)', ui: 'lines'}),
  filled: z.array(z.string()).length(3).meta({title: 'Ba ô (đã điền)', ui: 'lines'}),
  ...itemsAtShape,
});
export const Help: React.FC<MotionProps<typeof HelpSchema>> = ({course, fields, filled, itemTimes}) => {
  const t = useSeconds();
  const {content} = useKit();
  const tc = itemTime(itemTimes, 0, 0.4);
  const tai = itemTime(itemTimes, 1, 3.3);
  const kinds = ['people', 'coin', 'trend'] as const;
  const geom = FIELD_GEOM(content.w);
  const rowH = 150;
  const gap = 20;
  const stackH = 3 * rowH + 2 * gap;
  return (
    <AbsoluteFill>
      <Content>
        <div style={{position: 'absolute', left: 0, top: 0}}>
          <Words text={course} at={tc} t={t} width={content.w} height={330} max={118} hl="AI" />
        </div>
        <div style={{position: 'absolute', left: 0, bottom: stackH + 24, ...rise(t, tai - 0.25, {dy: 80, tilt: 12, kind: 'snap'})}}>
          <Glass t={t} sweep={tai - 0.2} radius={36} inner={{display: 'flex', alignItems: 'center', gap: 16, padding: '12px 32px 12px 20px'}}>
            <Sparkle size={44} color={C.yellow} />
            <span style={{fontFamily, fontSize: 48, fontWeight: 800, color: C.white, letterSpacing: -0.5, lineHeight: 1.2}}>AI viết bài</span>
          </Glass>
        </div>
        {fields.map((f, i) => {
          const at = itemTime(itemTimes, 2 + i, 4.7 + i);
          return (
            <div key={i} style={{position: 'absolute', left: geom[i][0], bottom: (2 - i) * (rowH + gap), ...rise(t, tai - 0.1 + i * 0.1, {dy: 150, tilt: 12})}}>
              <FieldRow label={f} answer={filled[i]} kind={kinds[i]} width={geom[i][1]} height={rowH} t={t} tFill={at} sweep={tai + i * 0.1} />
            </div>
          );
        })}
      </Content>
    </AbsoluteFill>
  );
};

/* ---------- practice: headline, "Kèm 1-1" glass badge, post card at the bottom whose photo becomes the student's product ---------- */
export const PracticeSchema = z.object({
  photoA: media('Ảnh mẫu'),
  photoB: media('Ảnh sản phẩm của học viên'),
  title: text('Dòng chính'),
  badge: text('Huy hiệu'),
  ...itemsAtShape,
});
export const Practice: React.FC<MotionProps<typeof PracticeSchema>> = ({photoA, photoB, title, badge, itemTimes}) => {
  const t = useSeconds();
  const {content} = useKit();
  const tt = itemTime(itemTimes, 0, 0.05);
  const tcard = itemTime(itemTimes, 1, 0.6);
  const tswap = itemTime(itemTimes, 2, 0.9);
  const tb = itemTime(itemTimes, 3, 2.3);
  const sw = K.ease(clamp((t - tswap) / 0.5));
  const cw = content.w - 40;
  const badgeSize = useFit(badge, 330, 90, 64, {weight: 900, lh: 1.2, wrap: false});
  const photoNode = (
    <div style={{position: 'absolute', inset: 0}}>
      <Footage src={photoB} focus={[0.5, 0.5]} credit="none" />
      {sw < 1 && (
        <div style={{position: 'absolute', inset: 0, clipPath: `inset(0 0 0 ${sw * 100}%)`}}>
          <Footage src={photoA} focus={[0.5, 0.5]} credit="none" />
        </div>
      )}
      {sw > 0 && sw < 1 && <div style={{position: 'absolute', top: 0, bottom: 0, left: `${sw * 100}%`, width: 10, marginLeft: -5, background: C.white, boxShadow: '0 0 40px 14px rgba(255,255,255,.8)'}} />}
    </div>
  );
  return (
    <AbsoluteFill>
      <Content>
        <div style={{position: 'absolute', left: 0, top: 0}}>
          <Words text={title} at={tt} t={t} width={content.w} height={390} max={130} hl="sản phẩm" />
        </div>
        <div style={{position: 'absolute', right: 0, top: 400, ...rise(t, tb, {dy: -50, dx: 60, tilt: 14, kind: 'snap', from: 0.8})}}>
          <Glass t={t} sweep={tb + 0.1} radius={46} style={{border: `1.5px solid rgba(255,255,255,.55)`}} inner={{display: 'flex', alignItems: 'center', gap: 18, padding: '16px 36px 16px 24px'}}>
            <div style={{width: 76, height: 76, borderRadius: 38, background: C.yellow, display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 8px 22px rgba(255,212,0,.45)'}}>
              <IconPair size={46} color={C.ink} />
            </div>
            <span style={{fontFamily, fontSize: badgeSize, fontWeight: 900, color: C.white, letterSpacing: -1, lineHeight: 1.2, whiteSpace: 'nowrap'}}>{badge}</span>
          </Glass>
        </div>
        <div style={{position: 'absolute', left: 20, bottom: 0, ...rise(t, tcard, {dy: 160, tilt: 12})}}>
          <PostCard photo={photoA} width={cw} photoH={250} t={t} sweep={tcard + 0.15} collapse={1} collapsedPhotoH={250} photoNode={photoNode} />
        </div>
      </Content>
      <CreditSlot src={photoA} slot={1} show={sw < 0.5} />
      <CreditSlot src={photoB} slot={1} show={sw >= 0.5} />
    </AbsoluteFill>
  );
};

/* ---------- opening + offer: the post turns into the opening card, the seal lands ---------- */
const CARD_H = 800;
const OpeningCard: React.FC<{t: number; width: number; places: string[]; at: number; chipAt: [number, number]; sweep?: number}> = ({t, width, places, at, chipAt, sweep}) => (
  <Glass t={t} sweep={sweep} radius={52} style={{width, height: CARD_H}} inner={{height: '100%', padding: '36px 44px', display: 'flex', flexDirection: 'column'}}>
    <div style={{display: 'flex', alignItems: 'center', gap: 14, height: 56}}>
      <Sparkle size={36} color={C.yellow} />
      <Words text="Tin Học Sao Việt · Khai giảng" at={at} t={t} width={width - 140} height={56} max={42} weight={800} tracking={-0.5} shadow={false} />
    </div>
    <div style={{marginTop: 2}}><Words text="Tháng" at={at + 0.12} t={t} width={width - 88} height={130} max={120} shadow={false} /></div>
    <div style={{marginTop: 6}}><Words text="12" at={at + 0.24} t={t} width={width - 88} height={310} max={300} color={C.yellow} tracking={-8} shadow={false} /></div>
    <div style={{display: 'flex', gap: 18, marginTop: 'auto'}}>
      {places.map((p, i) => (
        <div key={i} style={rise(t, chipAt[i], {dy: 40, tilt: 18, kind: 'snap', from: 0.8})}>
          <Chip label={p} t={t} size={52} />
        </div>
      ))}
    </div>
  </Glass>
);

export const OpeningSchema = z.object({
  photo: media('Ảnh trong bài'),
  title: text('Dòng chính'),
  places: z.array(z.string()).length(2).meta({title: 'Hai nơi khai giảng', ui: 'lines'}),
  ...itemsAtShape,
});
export const Opening: React.FC<MotionProps<typeof OpeningSchema>> = ({photo, places, itemTimes}) => {
  const t = useSeconds();
  const {content} = useKit();
  const tf = itemTime(itemTimes, 0, 1.1);
  const f0 = tf - 0.3;
  const f = K.ease(clamp((t - f0) / 0.55));
  const rot = f * 180;
  const front = rot < 90;
  const cw = content.w - 40;
  const top = (content.h - CARD_H) / 2 - 20;
  return (
    <AbsoluteFill>
      <Content>
        <div style={{position: 'absolute', left: 20, top, width: cw, height: CARD_H, ...rise(t, 0.05, {dy: 140, tilt: 12})}}>
          <div style={{width: cw, height: CARD_H, perspective: 2200}}>
            <div style={{width: cw, height: CARD_H, transform: `rotateY(${front ? rot : rot - 180}deg) scale(${1 + 0.05 * Math.sin(f * Math.PI)})`, filter: Math.sin(f * Math.PI) * 4 > 0.05 ? `blur(${(Math.sin(f * Math.PI) * 4).toFixed(2)}px)` : undefined}}>
              {front ? (
                <PostCard photo={photo} width={cw} photoH={CARD_H - postH(0)} t={t} />
              ) : (
                <OpeningCard t={t} width={cw} places={places} at={f0 + 0.35} chipAt={[itemTime(itemTimes, 1, 1.8), itemTime(itemTimes, 2, 2.35)]} />
              )}
            </div>
          </div>
        </div>
      </Content>
      <CreditSlot src={photo} slot={1} show={front} />
    </AbsoluteFill>
  );
};

export const OfferSchema = z.object({
  title: text('Dòng chính'),
  places: text('Hai nơi'),
  stamp: text('Con dấu'),
  stampSub: text('Con dấu (dòng phụ)'),
  note: text('Điều kiện'),
  ...itemsAtShape,
});
export const Offer: React.FC<MotionProps<typeof OfferSchema>> = ({places, stamp, stampSub, note, itemTimes}) => {
  const t = useSeconds();
  const {content} = useKit();
  const tn = itemTime(itemTimes, 0, 0.1);
  const ts = itemTime(itemTimes, 1, 1.8);
  const cw = content.w - 40;
  const s = slam(t, ts);
  const burst = clamp((t - ts - 0.06) / 0.55);
  const place = places.split('·').map((p) => p.trim());
  const cardTop = 150;
  return (
    <AbsoluteFill>
      <Content>
        <div style={{position: 'absolute', left: 20, top: cardTop, width: cw, height: CARD_H, ...rise(t, 0.05, {dy: 120, tilt: 12})}}>
          <div style={{transform: ts <= t ? `translate(${s.dx * 0.3}px, ${s.dy * 0.3}px)` : undefined}}>
            <OpeningCard t={t} width={cw} places={place} at={0.1} chipAt={[0.35, 0.45]} sweep={0.25} />
          </div>
        </div>
        <div style={{position: 'absolute', left: 20, top: cardTop + CARD_H + 24, ...rise(t, tn + 0.15, {dy: 60, tilt: 10, kind: 'snap'})}}>
          <Glass t={t} radius={40} inner={{display: 'flex', alignItems: 'center', gap: 16, padding: '12px 34px 12px 22px'}}>
            <div style={{width: 54, height: 54, borderRadius: 27, background: C.yellow, display: 'flex', alignItems: 'center', justifyContent: 'center'}}><Check size={34} /></div>
            <span style={{fontFamily, fontSize: 46, fontWeight: 800, color: C.white, letterSpacing: -0.5, lineHeight: 1.2}}>{note}</span>
          </Glass>
        </div>
        {t >= ts && (
          <div style={{position: 'absolute', left: 500, top: cardTop + 190, width: 380, height: 380, opacity: s.p, transform: `translate(${s.dx}px, ${s.dy}px) rotate(-8deg) scale(${s.scale})`}}>
            <Seal size={380} big={stamp} small={stampSub} burst={burst} />
          </div>
        )}
      </Content>
    </AbsoluteFill>
  );
};

/* ---------- cta: centered dark stage ---------- */
export const CtaSchema = z.object({
  lead: text('Lời mời'),
  button: text('Nút'),
  phone: text('Số Zalo'),
  place: text('Địa điểm'),
  ...itemsAtShape,
});
export const Cta: React.FC<MotionProps<typeof CtaSchema>> = ({lead, button, phone, place, brand, itemTimes}) => {
  const t = useSeconds();
  const {content} = useKit();
  const tb = itemTime(itemTimes, 0, 0.3);
  const tp = itemTime(itemTimes, 1, 0.6);
  const btnW = 640;
  const btnH = 160;
  const places = place.split('·').map((p) => p.trim());
  const shine = (t - tb - 0.5) % 2.6;
  const shineP = t - tb - 0.5 > 0 ? clamp(shine / 0.8) : 2;
  return (
    <AbsoluteFill style={stageBg(t)}>
      <Content style={{display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 44}}>
        {brand.logo && (
          <div {...auditRole('logo')} style={rise(t, 0.05, {dy: -60, tilt: -10})}>
            <Glass t={t} stage sweep={0.2} radius={44} inner={{padding: '14px 40px'}}>
              <Img src={staticFile(brand.logo)} style={{display: 'block', height: 120, width: 330, objectFit: 'contain'}} />
            </Glass>
          </div>
        )}
        <Words text={lead} at={0.2} t={t} width={content.w} height={100} max={80} weight={800} align="center" tracking={-1} shadow={false} />
        <div style={{position: 'relative', width: btnW, height: btnH, ...rise(t, tb, {dy: 100, tilt: 14, kind: 'snap'})}}>
          {[0, 1, 2].map((i) => {
            const ph = ((t - tb - 0.3 + i * 0.6) % 1.8 + 1.8) % 1.8 / 1.8;
            return t > tb + 0.3 ? <div key={i} style={{position: 'absolute', inset: 0, borderRadius: btnH / 2, border: '5px solid rgba(80,160,255,.75)', transform: `scale(${1 + 0.42 * ph})`, opacity: (1 - ph) * 0.7}} /> : null;
          })}
          <div {...auditRole('cta')} style={{position: 'absolute', inset: 0, borderRadius: btnH / 2, overflow: 'hidden', background: `linear-gradient(135deg, #2D8CFF 0%, ${C.zalo} 55%, #0050CC 100%)`, boxShadow: '0 30px 70px rgba(0,104,255,.55), inset 0 2px 0 rgba(255,255,255,.55)', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 26}}>
            <Chat size={92} />
            <span style={{fontFamily, fontSize: 86, fontWeight: 900, color: C.white, letterSpacing: -1.5}}>{button}</span>
            {shineP >= 0 && shineP <= 1 && <div style={{position: 'absolute', top: '-30%', bottom: '-30%', width: '22%', left: `${-30 + shineP * 160}%`, transform: 'skewX(-22deg)', background: 'linear-gradient(90deg, rgba(255,255,255,0), rgba(255,255,255,.65), rgba(255,255,255,0))'}} />}
          </div>
        </div>
        <div {...auditRole('cta')} style={{filter: `drop-shadow(0 0 ${18 + 14 * pulse(t, 1.6)}px rgba(255,212,0,.35))`}}>
          <Odometer text={phone} at={tp} t={t} width={content.w - 6} max={170} color={C.yellow} />
        </div>
        <div style={{display: 'flex', gap: 20}}>
          {places.map((p, i) => (
            <div key={i} style={rise(t, tp + 0.5 + i * 0.1, {dy: 40, tilt: 16, kind: 'snap', from: 0.85})}>
              <Chip label={p} t={t} size={52} />
            </div>
          ))}
        </div>
      </Content>
    </AbsoluteFill>
  );
};
