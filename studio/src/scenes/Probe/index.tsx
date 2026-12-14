// Minimal scene template that exercises the plumbing (style tokens, layouts, sample media). Task 1b deletes it.
import React from 'react';
import {AbsoluteFill} from 'remotion';
import {Footage} from '../../kit';
import {choice, media, text, z, type MotionProps} from '../../motion/schema';
import {useStyle} from '../../styles';
import {defineScene} from '../define';

const schema = z.object({
  layout: choice('Bố cục', ['plain', 'media'], 'plain', {plain: 'Chữ trên nền', media: 'Chữ trên hình'}),
  text: text('Chữ'),
  src: media('Hình').optional(),
});

const Probe: React.FC<MotionProps<typeof schema>> = ({layout, text: line, src, area}) => {
  const s = useStyle();
  const onMedia = layout === 'media' && !!src;
  return (
    <AbsoluteFill style={{background: s.color.ground}}>
      {onMedia && <Footage src={src} credit="none" />}
      {onMedia && <AbsoluteFill style={{background: s.color.scrim}} />}
      <AbsoluteFill style={{alignItems: 'center', justifyContent: 'center', padding: area.width * 0.08}}>
        <div style={{
          color: onMedia ? s.color.inkOnMedia : s.color.ink, fontFamily: s.font.display, fontWeight: s.font.displayWeight,
          fontSize: area.width * 0.07, lineHeight: 1.2, textAlign: 'center', textTransform: s.font.upper ? 'uppercase' : 'none',
          borderBottom: `${s.shape.stroke}px solid ${s.color.accent}`,
        }}>{line}</div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

export default defineScene({component: Probe, schema});
