import React from 'react';
import {useFontsLoaded} from '../../fit';
import {Footage, itemTime, itemsAtShape} from '../../kit';
import {media, z, type MotionProps} from '../../motion/schema';
import {Badge, Card, Plate, Stage} from './parts';
import {C} from './style';

export const HookSchema = z.object({
  photo: media('Ảnh minh họa mở đầu'),
  ...itemsAtShape,
});

type Props = MotionProps<typeof HookSchema>;

/** s1: Stressed seller in a framed photo; "Bị từ chối?" lands on spoken words, red X badge stamps on "chối". */
export const Hook: React.FC<Props> = ({photo, itemTimes}) => {
  const loaded = useFontsLoaded();
  if (!loaded) return null;
  const bi = itemTime(itemTimes, 0, 0.9);
  const tu = itemTime(itemTimes, 1, 1.05);
  const chi = itemTime(itemTimes, 2, 1.25);

  return (
    <Stage>
      <Card style={{background: C.soft, overflow: 'hidden'}}>
        <Footage
          src={photo}
          focus={[0.5, 0.14]}
          style={{width: '100%', height: '100%', borderRadius: 44}}
        />
        <Plate
          size={92}
          style={{left: 36, top: 670}}
          words={[
            {w: 'Bị', at: bi},
            {w: 'từ chối?', at: tu, hi: true},
          ]}
        />
      </Card>
      <Badge at={chi + 0.05} to="no" />
    </Stage>
  );
};
