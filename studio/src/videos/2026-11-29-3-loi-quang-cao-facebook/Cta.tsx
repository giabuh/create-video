import React from 'react';
import {useFontsLoaded} from '../../fit';
import {auditRole, itemTime, itemsAtShape, useKit, useSeconds} from '../../kit';
import {text, z, type MotionProps} from '../../motion/schema';
import {Badge, Plate, Rise, Stage} from './parts';
import {C, cardRect, head, prog} from './style';

export const CtaSchema = z.object({
  brandLabel: text('Tên trung tâm').default('Tin Học Sao Việt'),
  phone: text('Số điện thoại').default('0876 929 145'),
  actionLabel: text('Lời kêu gọi').default('Gọi tư vấn khóa học'),
  ...itemsAtShape,
});

type Props = MotionProps<typeof CtaSchema>;

/** s10: Closing CTA over the centre's own classroom footage; verdict badge becomes a ringing green phone. */
export const Cta: React.FC<Props> = ({brandLabel, phone, actionLabel, itemTimes}) => {
  const t = useSeconds();
  const kit = useKit();
  const loaded = useFontsLoaded();
  if (!loaded) return null;

  const {content} = kit;
  const {card, badge} = cardRect(kit);

  const tin = itemTime(itemTimes, 0, 1.5);
  const sao = itemTime(itemTimes, 1, 1.9);
  const goi = itemTime(itemTimes, 3, 3.0);
  const kh = itemTime(itemTimes, 4, 3.3);
  const chin = itemTime(itemTimes, 5, 4.1);
  const mot = itemTime(itemTimes, 6, 4.9);

  const ring = t > goi ? Math.sin((t - goi) * 22) * 7 * Math.exp(-((t - goi) % 1.4) * 2.2) : 0;
  const pulse = t > goi ? ((t - goi) % 1.4) / 1.4 : 0;
  const cardAt = Math.max(0, kh - 0.25);
  const cardP = prog(t, cardAt, 0.5);

  const phoneGroups = phone.trim().split(/\s+/);
  const phoneTimes = [kh, chin, mot];
  const brandWords = brandLabel.trim().split(/\s+/);
  const brandLeft = brandWords.slice(0, 2).join(' ');
  const brandRight = brandWords.slice(2).join(' ');
  const badgeCy = content.y + 150;

  return (
    <Stage dark>
      <div
        style={{
          position: 'absolute',
          inset: 0,
          background:
            'linear-gradient(to bottom, rgba(11,21,48,.74) 0%, rgba(11,21,48,.38) 45%, rgba(11,21,48,.72) 100%)',
        }}
      />

      <Plate
        size={74}
        light
        role="logo"
        style={{left: card.x, top: content.y + 204}}
        words={
          brandRight
            ? [
                {w: brandLeft, at: tin},
                {w: brandRight, at: sao},
              ]
            : [{w: brandLabel, at: tin}]
        }
      />

      {/* Signature verdict badge turned into a ringing phone */}
      <div
        style={{
          position: 'absolute',
          left: badge.cx - 120,
          top: badgeCy - 120,
          width: 240,
          height: 240,
        }}
      >
        {t > goi && (
          <div
            style={{
              position: 'absolute',
              left: 120 - badge.r,
              top: 120 - badge.r,
              width: badge.r * 2,
              height: badge.r * 2,
              borderRadius: badge.r,
              border: `8px solid ${C.yes}`,
              opacity: 0.6 * (1 - pulse),
              transform: `scale(${1 + pulse * 0.7})`,
            }}
          />
        )}
        <Badge at={goi} to="yes" from="yes" cx={120} cy={120} r={badge.r}>
          <svg
            width={badge.r * 2}
            height={badge.r * 2}
            viewBox="-50 -50 100 100"
            style={{position: 'absolute', inset: 0, transform: `rotate(${ring}deg)`}}
          >
            <path
              d="M-20 -28 Q-28 -28 -28 -18 Q-28 26 18 30 Q28 30 28 22 L28 14 Q28 8 22 7 L12 4 Q7 3 4 7 L1 11 Q-14 4 -18 -10 L-14 -13 Q-9 -16 -10 -21 L-12 -30 Q-13 -28 -20 -28Z"
              fill="#fff"
            />
          </svg>
        </Badge>
      </div>

      {/* Hero hotline card — block layout keeps phone number as one measured CTA block */}
      {t >= cardAt && (
        <div
          style={{
            position: 'absolute',
            left: card.x,
            width: card.w,
            top: content.y + 424,
            padding: '44px 36px 38px',
            boxSizing: 'border-box',
            borderRadius: 46,
            background: '#fff',
            boxShadow: '0 30px 60px rgba(11,21,48,.45)',
            opacity: cardP,
            transform: `translateY(${(1 - cardP) * 54}px)`,
            textAlign: 'center',
          }}
        >
          <div
            {...auditRole('cta')}
            style={{
              display: 'block',
              ...head(92, C.ink),
              letterSpacing: 1,
              whiteSpace: 'nowrap',
            }}
          >
            {phoneGroups.map((g, i) => (
              <React.Fragment key={i}>
                {i > 0 ? ' ' : null}
                <Rise at={phoneTimes[i] ?? kh} ghostOpacity={0.18}>{g}</Rise>
              </React.Fragment>
            ))}
          </div>
          <div
            style={{
              marginTop: 18,
              ...head(38, C.royal),
              opacity: 0.9,
            }}
          >
            {actionLabel}
          </div>
        </div>
      )}
    </Stage>
  );
};
