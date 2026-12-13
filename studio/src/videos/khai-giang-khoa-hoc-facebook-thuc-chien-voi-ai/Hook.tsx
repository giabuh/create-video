import React from 'react';
import {AbsoluteFill} from 'remotion';
import {Content, itemTime, itemsAtShape, useKit, useSeconds} from '../../kit';
import {media, text, z, type MotionProps} from '../../motion/schema';
import {AiChat, CreditSlot, PostCard} from './ui';
import {rise} from './style';

export const HookSchema = z.object({
  photo: media('Ảnh trong bài'),
  prompt: text('Câu hỏi gõ vào AI'),
  ...itemsAtShape,
});
/** Hook: AI chat glass in the bottom third types the question, the drafted post springs up above it. */
export const Hook: React.FC<MotionProps<typeof HookSchema>> = ({photo, prompt, itemTimes}) => {
  const t = useSeconds();
  const {content} = useKit();
  const t0 = itemTime(itemTimes, 0, 0.13);
  const t1 = itemTime(itemTimes, 1, 1.04);
  const t2 = itemTime(itemTimes, 2, 1.58);
  return (
    <AbsoluteFill>
      <Content style={{display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', alignItems: 'center', gap: 26}}>
        <div style={rise(t, t2, {dy: 150, tilt: 14})}>
          <PostCard photo={photo} width={content.w - 40} photoH={340} t={t} sweep={t2 + 0.15} />
        </div>
        <div style={{...rise(t, Math.max(0, t0 - 0.12), {dy: 90, tilt: 12}), width: content.w}}>
          <AiChat text={prompt} width={content.w} t={t} typeFrom={t0} typeTo={t1 + 0.35} />
        </div>
      </Content>
      <CreditSlot src={photo} slot={1} show={t >= t2} />
    </AbsoluteFill>
  );
};
