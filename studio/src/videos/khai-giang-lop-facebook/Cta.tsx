import React from 'react';
import {Img, staticFile} from 'remotion';
import {useFontsLoaded, widthOf} from '../../fit';
import {fontFamily, headingFamily} from '../../fonts';
import {Content, FitText, auditRole, itemTime, itemsAtShape, useKit, useSeconds} from '../../kit';
import {lines, text, z, type MotionProps} from '../../motion/schema';
import {Bubble, Dots, Pop, Stage} from './parts';
import {C, useSpringK} from './style';

export const CtaSchema = z.object({
  ask: text('Lời mời nhắn tin'),
  phone: text('Số điện thoại'),
  places: lines('Địa điểm (chip nhỏ)'),
  ...itemsAtShape,
});

type Props = MotionProps<typeof CtaSchema>;

/** Closing send: the invite lands as a received bubble, the phone number is the hero sent bubble, place chips and logo close it. */
export const Cta: React.FC<Props> = ({ask, phone, places, itemTimes, brand}) => {
  const t = useSeconds();
  const {content} = useKit();
  const loaded = useFontsLoaded();
  const t0 = itemTime(itemTimes, 0, 0.2);
  const t1 = itemTime(itemTimes, 1, 2.6);
  const logoS = useSpringK(t, t1 + 1.2);
  if (!loaded) return null;
  const numSize = Math.min(220, Math.floor(((content.w - 120) / (widthOf(phone, 100, 900, headingFamily) / 100))));
  const bounce = t >= t1 ? 1 + 0.025 * Math.sin((t - t1) * 5) * Math.exp(-(t - t1) * 0.6) : 1;

  return (
    <Stage>
      <Content>
        <Dots side="in" from={0.05} until={t0} pos={{left: 0, top: 60}} />
        <Bubble side="in" at={t0} left={0} top={60} w={content.w - 40} h={250} style={{padding: '18px 40px'}}>
          <FitText text={ask} width={content.w - 40 - 80} height={214} max={78} weight={800} role="cta" style={{display: 'flex', alignItems: 'center', color: C.ink}} />
        </Bubble>
        <Dots side="out" from={t0 + 0.5} until={t1} pos={{right: 0, top: 400}} />
        <Pop at={t1} side="out" style={{left: 0, top: 380, width: content.w, height: numSize * 1.05 + 120, transform: `scale(${bounce})`}}>
          <div {...auditRole('cta')} style={{background: C.sun, color: C.ink, borderRadius: '60px 60px 12px 60px', height: '100%', boxShadow: '0 18px 40px rgba(0,0,0,.35)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', fontFamily}}>
            <div style={{fontWeight: 800, fontSize: 44, lineHeight: 1.2}}>Nhắn Zalo</div>
            <div style={{fontFamily: headingFamily, fontWeight: 900, fontSize: numSize, lineHeight: 1.05, whiteSpace: 'nowrap'}}>{phone}</div>
          </div>
        </Pop>
        {places.map((p, i) => (
          <Pop key={i} at={t1 + 0.6 + i * 0.15} side="in" style={{left: i * 280, top: 380 + numSize * 1.05 + 120 + 50, width: 260, height: 92}}>
            <div style={{background: C.white, color: C.ink, borderRadius: '46px 46px 46px 10px', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '0 20px'}}>
              <FitText text={p} width={220} height={72} max={46} weight={800} wrap={false} style={{display: 'flex', justifyContent: 'center', alignItems: 'center', color: C.ink}} />
            </div>
          </Pop>
        ))}
        {t >= t1 + 1.2 && brand.logo && (
          <div {...auditRole('logo')} style={{position: 'absolute', left: content.w / 2 - 170, top: content.h - 190, width: 340, height: 176, opacity: Math.min(1, logoS * 3), transform: `translateY(${(1 - Math.min(1, logoS)) * 28}px)`}}>
            <div style={{position: 'absolute', inset: 0, background: C.white, borderRadius: 30, boxShadow: '0 14px 30px rgba(0,0,0,.28)'}}>
              <Img src={staticFile(brand.logo)} style={{position: 'absolute', left: 28, top: 16, width: 284, height: 144, objectFit: 'contain'}} />
            </div>
          </div>
        )}
      </Content>
    </Stage>
  );
};
