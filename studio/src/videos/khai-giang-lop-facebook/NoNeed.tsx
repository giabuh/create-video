import React from 'react';
import {useFontsLoaded} from '../../fit';
import {Content, FitText, itemTime, itemsAtShape, useKit, useSeconds} from '../../kit';
import {lines, z, type MotionProps} from '../../motion/schema';
import {Bubble, Stage} from './parts';
import {C} from './style';

export const NoNeedSchema = z.object({
  items: lines('Mỗi dòng: "Nỗi lo|Câu trả lời" (nỗi lo bị gạch, câu trả lời hiện ra)'),
  ...itemsAtShape,
});

type Props = MotionProps<typeof NoNeedSchema>;

/** Chat of fears: each received bubble is struck 0.6 s after it lands and answered by a sent bubble. */
export const NoNeed: React.FC<Props> = ({items, itemTimes}) => {
  const t = useSeconds();
  const {content} = useKit();
  const loaded = useFontsLoaded();
  if (!loaded) return null;
  const n = items.length;
  const slot = (content.h - 60) / n;
  const bh = Math.min(200, slot * 0.46);
  const bw = 700;

  return (
    <Stage>
      <Content>
        {items.map((row, i) => {
          const [fear, answer = ''] = row.split('|');
          const at = itemTime(itemTimes, i, 0.3 + i * 1.8);
          const struck = t >= at + 0.6;
          const y = 30 + i * slot;
          return (
            <React.Fragment key={i}>
              <Bubble side="in" at={at} left={0} top={y} w={bw} h={bh} style={{padding: '14px 36px', opacity: struck ? 0.72 : 1}}>
                <FitText
                  text={fear}
                  width={bw - 72}
                  height={bh - 28}
                  max={56}
                  weight={800}
                  style={{display: 'flex', alignItems: 'center', color: C.ink, textDecoration: struck ? 'line-through' : 'none', textDecorationColor: C.no, textDecorationThickness: 7}}
                />
              </Bubble>
              <Bubble side="out" at={at + 0.6} left={content.w - bw - 20} top={y + bh + 16} w={bw + 20} h={bh} style={{padding: '14px 36px'}}>
                <FitText text={answer} width={bw + 20 - 72} height={bh - 28} max={56} weight={800} style={{display: 'flex', alignItems: 'center', color: C.ink}} />
              </Bubble>
            </React.Fragment>
          );
        })}
      </Content>
    </Stage>
  );
};
