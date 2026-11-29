import React from 'react';
import {AbsoluteFill} from 'remotion';
import {Content, FitText, Footage, useKit} from '../../kit';
import {choice, z, type MotionProps} from '../../motion/schema';

export const KitCasesSchema = z.object({
  case: choice('Trường hợp kit', ['fit', 'safe', 'credit'], 'fit'),
});

// 60 short Vietnamese words that fit 600x200 at >= 28px when properly fitted
const SIXTY_WORDS = Array.from({length: 12}, () => 'đi học làm bài tốt').join(' ');

export const KitCases: React.FC<MotionProps<typeof KitCasesSchema>> = ({case: kind}) => {
  const {content} = useKit();

  if (kind === 'fit') {
    return (
      <AbsoluteFill style={{background: '#0B1530'}}>
        <div style={{position: 'absolute', left: 100, top: 300}}>
          <FitText
            text={SIXTY_WORDS}
            width={600}
            height={200}
            max={48}
            weight={600}
            lineHeight={1.1}
            style={{color: '#FFFFFF'}}
          />
        </div>
      </AbsoluteFill>
    );
  }

  if (kind === 'safe') {
    return (
      <AbsoluteFill style={{background: '#0B1530'}}>
        <Content>
          <FitText
            text="Nội dung nằm trọn trong vùng an toàn phía trên phụ đề"
            width={content.w}
            height={content.h}
            max={72}
            weight={800}
            style={{color: '#FFFFFF'}}
          />
        </Content>
      </AbsoluteFill>
    );
  }

  return (
    <AbsoluteFill style={{background: '#0B1530'}}>
      <Content>
        <Footage src="_smoke.jpg" focus={[0.5, 0.5]} style={{width: content.w, height: 700, borderRadius: 24}} />
      </Content>
    </AbsoluteFill>
  );
};
