import React from 'react';
import {useFontsLoaded} from '../../fit';
import {Content, FitText, itemTime, itemsAtShape, useKit} from '../../kit';
import {lines, optText, z, type MotionProps} from '../../motion/schema';
import {Bubble, Pop} from './parts';
import {C} from './style';

export const ProofSchema = z.object({
  tag: optText('Nhãn nguồn ở góc trên (VD: tên trung tâm)'),
  lines: lines('Các bong bóng gửi đi (mỗi dòng một bong bóng, theo itemsAt)'),
  ...itemsAtShape,
});

type Props = MotionProps<typeof ProofSchema>;

/** Info over real footage (the footage is the scene's own media): a tag plus sent bubbles stacked at the bottom of the content zone. */
export const Proof: React.FC<Props> = ({tag, lines: rows, itemTimes}) => {
  const {content} = useKit();
  const loaded = useFontsLoaded();
  if (!loaded) return null;
  const bh = 128;
  const gap = 18;
  const n = rows.length;

  return (
    <div style={{position: 'absolute', inset: 0}}>
      <div style={{position: 'absolute', left: 0, right: 0, bottom: 0, height: 1100, background: 'linear-gradient(to top, rgba(11,21,48,.82), rgba(11,21,48,0))'}} />
      <div style={{position: 'absolute', left: 0, right: 0, top: 0, height: 420, background: 'linear-gradient(to bottom, rgba(11,21,48,.6), rgba(11,21,48,0))'}} />
      <Content>
        {tag && (
          <Pop at={itemTime(itemTimes, 0, 0.2) - 0.05} side="in" style={{left: 0, top: 20, width: content.w - 200, height: 88}}>
            <div style={{background: C.white, borderRadius: '44px 44px 44px 10px', height: '100%', padding: '0 34px', display: 'flex', alignItems: 'center', boxShadow: '0 14px 30px rgba(0,0,0,.28)'}}>
              <FitText text={tag} width={content.w - 200 - 68} height={72} max={52} weight={800} wrap={false} style={{color: C.royal}} />
            </div>
          </Pop>
        )}
        {rows.map((r, i) => (
          <Bubble key={i} side="out" at={itemTime(itemTimes, i, 0.4 + i * 0.9)} left={80} top={content.h - 24 - (n - i) * bh - (n - 1 - i) * gap} w={content.w - 80} h={bh} style={{padding: '10px 36px'}}>
            <FitText text={r} width={content.w - 80 - 72} height={bh - 20} max={62} weight={800} wrap={false} style={{display: 'flex', alignItems: 'center', color: C.ink}} />
          </Bubble>
        ))}
      </Content>
    </div>
  );
};
