import React from 'react';
import {useFontsLoaded, widthOf} from '../../fit';
import {fontFamily, headingFamily} from '../../fonts';
import {Content, FitText, itemTime, itemsAtShape, useKit} from '../../kit';
import {lines, text, z, type MotionProps} from '../../motion/schema';
import {Bubble, Pop} from './parts';
import {C} from './style';

export const OfferSchema = z.object({
  big: text('Số lớn (VD: 35%)'),
  label: text('Chữ dưới số lớn'),
  places: lines('Địa điểm (mỗi dòng một thẻ)'),
  ...itemsAtShape,
});

type Props = MotionProps<typeof OfferSchema>;

const PIN = 'M12 2C8.1 2 5 5.1 5 9c0 5.2 7 13 7 13s7-7.8 7-13c0-3.9-3.1-7-7-7zm0 9.5A2.5 2.5 0 1 1 12 6.5a2.5 2.5 0 0 1 0 5z';

/** Offer over real footage: a giant sent bubble with the figure, then place pills on their spoken words. */
export const Offer: React.FC<Props> = ({big, label, places, itemTimes}) => {
  const {content} = useKit();
  const loaded = useFontsLoaded();
  if (!loaded) return null;
  const size = Math.min(380, Math.floor((content.w - 120) / (widthOf(big, 100, 900, headingFamily) / 100)));
  const pillW = (content.w - 20 * (places.length - 1)) / places.length;

  return (
    <div style={{position: 'absolute', inset: 0}}>
      <div style={{position: 'absolute', inset: 0, background: 'linear-gradient(to bottom, rgba(11,21,48,.7), rgba(11,21,48,.15) 45%, rgba(11,21,48,.85))'}} />
      <Content>
        <Bubble side="out" at={itemTime(itemTimes, 0, 0.3)} left={0} top={60} w={content.w} h={size + 150} style={{padding: '14px 30px', display: 'flex', flexDirection: 'column', alignItems: 'center'}}>
          <div style={{fontFamily: headingFamily, fontWeight: 900, fontSize: size, lineHeight: 1.05, color: C.ink}}>{big}</div>
          <FitText text={label} width={content.w - 100} height={80} max={64} weight={800} wrap={false} style={{color: C.ink, textAlign: 'center', marginTop: -8}} />
        </Bubble>
        {places.map((p, i) => (
          <Pop key={i} at={itemTime(itemTimes, 1 + i, 1.6 + i * 0.5)} side="in" style={{left: i * (pillW + 20), top: content.h - 130, width: pillW, height: 106}}>
            <div style={{background: C.white, borderRadius: '53px 53px 53px 12px', height: '100%', display: 'flex', alignItems: 'center', gap: 14, padding: '0 28px', boxShadow: '0 14px 30px rgba(0,0,0,.28)', fontFamily}}>
              <svg width={44} height={44} viewBox="0 0 24 24" style={{flex: 'none'}}>
                <path d={PIN} fill={C.royal} />
              </svg>
              <FitText text={p} width={pillW - 56 - 58} height={84} max={52} weight={800} wrap={false} style={{display: 'flex', alignItems: 'center', color: C.ink}} />
            </div>
          </Pop>
        ))}
      </Content>
    </div>
  );
};
