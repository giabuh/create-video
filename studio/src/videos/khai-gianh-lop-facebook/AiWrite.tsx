import React from 'react';
import {useCurrentFrame} from 'remotion';
import {useFontsLoaded} from '../../fit';
import {fontFamily} from '../../fonts';
import {enterAt, itemTime, itemsAtShape, useSeconds} from '../../kit';
import {auditRole} from '../../kit';
import {media, text, z, type MotionProps} from '../../motion/schema';
import {Card, PostAt, Rise, Stage, Out} from './parts';
import {C, K, POSE, T, clamp01, lerp} from './style';

export const AiWriteSchema = z.object({
  photo: media('Ảnh trong bài đăng'),
  before: text('Nội dung bài đăng ban đầu'),
  after: text('Nội dung bài đăng do AI viết'),
  ask: text('Yêu cầu gửi cho trợ lý AI'),
  label: text('Nhãn nhỏ (Minh họa)'),
  ...itemsAtShape,
});

type Props = MotionProps<typeof AiWriteSchema>;

const Sparkle: React.FC = () => (
  <div style={{width: 56, height: 56, borderRadius: 28, background: C.navy, display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 'none'}}>
    <svg width={32} height={32} viewBox="0 0 24 24">
      <path d="M12 2C12.8 8 16 11.2 22 12C16 12.8 12.8 16 12 22C11.2 16 8 12.8 2 12C8 11.2 11.2 8 12 2Z" fill="#fff" />
    </svg>
  </div>
);

const CARD = {x: 96, y: 190, w: 984};
const GHOST_FROM = {x: CARD.x + 40 + 28, y: 560};
const GHOST_TO = {x: POSE.right.x - 260 + 32, y: POSE.right.y - 350 + 108};

/** Scene: post stays right; an AI composer types the post, the text flies into the post. Starts and ends at POSE.right. */
export const AiWrite: React.FC<Props> = ({photo, before, after, ask, label, itemTimes, layerSeconds}) => {
  const t = useSeconds();
  const frame = useCurrentFrame();
  const loaded = useFontsLoaded();
  if (!loaded) return null;
  const a0 = itemTime(itemTimes, 0, 0.1);
  const a1 = itemTime(itemTimes, 1, 1.6);
  const a2 = itemTime(itemTimes, 2, 3.3);
  const FLY = 0.55;

  const draft = clamp01((t - a0) / 0.4) * (1 - clamp01((t - (a2 + FLY)) / 0.4));
  const swapped = t >= a2 + FLY;
  const typeDur = Math.max(0.5, a2 - a1 - 0.3);
  const n = Math.floor(clamp01((t - a1) / typeDur) * after.length);
  const typing = t >= a1 && n < after.length;
  const caretOn = typing || t < a2 ? Math.floor(frame / 8) % 2 === 0 : false;
  const fly = K.ease(clamp01((t - a2) / FLY));
  const flash = swapped ? 1 - clamp01((t - a2 - FLY) / 0.7) : 0;
  const replyDim = t >= a2 ? 1 - 0.65 * clamp01((t - a2) / FLY) : 1;

  const flashEl = flash > 0 ? <div style={{position: 'absolute', left: 22, top: 108, width: 476, height: 92, borderRadius: 14, background: C.sun, opacity: 0.55 * flash}} /> : null;

  return (
    <Stage>
      <Out dur={layerSeconds}>
      <Rise at={a0 + 0.15} dy={40} style={{position: 'absolute', left: CARD.x, top: CARD.y, width: CARD.w}}>
        <Card>
          <div style={{display: 'flex', alignItems: 'center', gap: 18}}>
            <Sparkle />
            <div style={{...T.h3, fontFamily}}>Trợ lý AI</div>
            <div style={{marginLeft: 'auto', padding: '6px 20px', borderRadius: 999, background: 'rgba(11,21,48,.06)', color: C.muted, ...T.small, fontFamily}}>{label}</div>
          </div>
          <div style={{height: 1.5, background: C.line, margin: '28px 0'}} />
          <Rise at={a0 + 0.55} style={{display: 'flex', justifyContent: 'flex-end'}}>
            <div style={{maxWidth: 700, padding: '18px 28px', borderRadius: '28px 28px 8px 28px', background: C.navy, color: '#fff', ...T.body, fontFamily}}>{ask}</div>
          </Rise>
          <div style={{marginTop: 28, minHeight: 250}}>
            {t >= a1 - 0.15 ? (
              <div style={{opacity: Math.min(enterAt(t, a1 - 0.15, K, 0.25), replyDim), display: 'flex', gap: 16, alignItems: 'flex-start'}}>
                <Sparkle />
                <div style={{flex: 1, padding: '18px 28px', borderRadius: '28px 28px 28px 8px', background: C.paper, ...T.body, fontFamily, color: C.ink}}>
                  {after.slice(0, n)}
                  <span style={{opacity: 0}}>{after.slice(n)}</span>
                  {caretOn ? <span style={{display: 'inline-block', position: 'relative', width: 0, height: 0}}><span style={{position: 'absolute', left: 3, top: '-0.95em', width: 4, height: '1.1em', background: C.navy}} /></span> : null}
                </div>
              </div>
            ) : null}
          </div>
        </Card>
      </Rise>
      </Out>
      <PostAt pose={POSE.right} state={{photo, text: swapped ? after : before, likes: 3, msgs: 1, draft, over: flashEl}} />
      {t >= a2 && fly < 1 ? (
        <div
          {...auditRole('decorative')}
          style={{
            position: 'absolute',
            left: lerp(GHOST_FROM.x, GHOST_TO.x, fly),
            top: lerp(GHOST_FROM.y, GHOST_TO.y, fly) - 40 * Math.sin(fly * Math.PI),
            width: lerp(820, 456, fly),
            opacity: 1 - 0.5 * fly * fly,
            fontFamily,
            fontSize: 28,
            fontWeight: 600,
            lineHeight: 1.4,
            color: C.ink,
            background: C.paper,
            borderRadius: 14,
            padding: '8px 14px',
            boxShadow: '0 12px 28px -10px rgba(11,21,48,.35)',
            display: '-webkit-box',
            WebkitLineClamp: 2,
            WebkitBoxOrient: 'vertical',
            overflow: 'hidden',
            boxSizing: 'border-box',
          }}
        >
          {after}
        </div>
      ) : null}
    </Stage>
  );
};
