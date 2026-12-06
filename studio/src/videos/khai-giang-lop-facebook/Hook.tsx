import React from 'react';
import {fontFamily} from '../../fonts';
import {useFontsLoaded} from '../../fit';
import {Content, Footage, itemTime, itemsAtShape, useSeconds} from '../../kit';
import {media, text, z, type MotionProps} from '../../motion/schema';
import {Dots, Pop} from './parts';
import {C, bubbleStyle, clamp01} from './style';

export const HookSchema = z.object({
  photo: media('Ảnh người thật'),
  text: text('Câu trong bong bóng (mỗi từ khớp một mục itemsAt)'),
  focusX: z.number().default(0.5).meta({title: 'Tiêu điểm ngang (0-1)'}),
  ...itemsAtShape,
});

type Props = MotionProps<typeof HookSchema>;

/** Real person on screen; a sent bubble is typed word by word on the spoken words. */
export const Hook: React.FC<Props> = ({photo, text: line, focusX, itemTimes}) => {
  const t = useSeconds();
  const loaded = useFontsLoaded();
  if (!loaded) return null;
  const words = line.split(/\s+/);
  const times = words.map((_, i) => itemTime(itemTimes, i, 0.3 + i * 0.3));
  const t0 = times[0];
  const drift = 1 + clamp01(t / 6) * 0.05;

  return (
    <div style={{position: 'absolute', inset: 0, overflow: 'hidden', background: C.ink}}>
      <div style={{position: 'absolute', inset: 0, transform: `scale(${drift})`, transformOrigin: '50% 20%'}}>
        <Footage src={photo} focus={[focusX, 0.2]} />
      </div>
      <div style={{position: 'absolute', left: 0, right: 0, bottom: 0, height: 1300, background: 'linear-gradient(to top, rgba(11,21,48,.9), rgba(11,21,48,0))'}} />
      <Content>
        <Dots side="out" from={0.05} until={t0 + 0.1} pos={{right: 0, bottom: 24}} />
        <Pop at={t0 - 0.1} side="out" style={{right: 0, bottom: 24, width: 830}}>
          <div style={{...bubbleStyle('out'), padding: '36px 44px 40px', fontFamily, fontWeight: 800, fontSize: 72, lineHeight: 1.25}}>
            {words.map((w, i) => (
              <span key={i} style={{opacity: t >= times[i] ? 1 : 0}}>
                {i > 0 ? ' ' : ''}
                {w}
              </span>
            ))}
          </div>
        </Pop>
      </Content>
    </div>
  );
};
