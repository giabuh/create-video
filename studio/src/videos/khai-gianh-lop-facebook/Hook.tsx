import React from 'react';
import {useFontsLoaded} from '../../fit';
import {FitText, Footage, itemTime, itemsAtShape, useKit, useSeconds} from '../../kit';
import {media, num, text, z, type MotionProps} from '../../motion/schema';
import {Calendar, Eyebrow, Rise, Stage} from './parts';
import {C, K, T, clamp01, lerp} from './style';

export const HookSchema = z.object({
  footage: media('Cảnh lớp học (video)'),
  from: num('Video: bắt đầu từ giây', {min: 0, step: 0.1}),
  eyebrow: text('Dòng nhỏ phía trên'),
  title: text('Tiêu đề (2 dòng)'),
  month: text('Tháng trên tờ lịch'),
  ...itemsAtShape,
});

type Props = MotionProps<typeof HookSchema>;

/** Scene 1: classroom footage, title rises line by line, the calendar flips in, then glides to the centre for Feed. */
export const Hook: React.FC<Props> = ({footage, from, eyebrow, title, month, itemTimes, layerSeconds}) => {
  const t = useSeconds();
  const {content} = useKit();
  const loaded = useFontsLoaded();
  if (!loaded) return null;
  const a0 = itemTime(itemTimes, 0, 0.1);
  const a1 = itemTime(itemTimes, 1, 0.7);
  const a2 = itemTime(itemTimes, 2, 1.2);
  const a3 = itemTime(itemTimes, 3, 2.2);
  // hand-off: footage and text fade to the paper ground, calendar glides to Feed's start (780,281)
  const g0 = layerSeconds - 0.55;
  const fade = K.ease(clamp01((t - g0) / 0.4));
  const glide = K.ease(clamp01((t - g0) / 0.45));
  const flip = K.ease(clamp01((t - a3) / 0.6));
  const big = 1.3 - 0.3 * glide; // starts large for impact, lands at Feed's size
  const calLeft = lerp(1430 - 180, 780, glide);
  const calTop = lerp(475 - 194, 281, glide);
  // shortcut: split at the word break nearest the middle; fine for 2 short lines
  const words = title.split(' ');
  const half = title.length / 2;
  let acc = 0;
  let cut = 1;
  words.forEach((w, i) => {
    acc += w.length + 1;
    if (i < words.length - 1 && Math.abs(acc - half) < Math.abs(words.slice(0, cut).join(' ').length + 1 - half)) cut = i + 1;
  });
  const colW = 1060;
  const lineH = Math.round(T.h1.fontSize * 1.1);

  return (
    <Stage>
      <div style={{position: 'absolute', inset: 0, opacity: 1 - fade}}>
        <div style={{position: 'absolute', inset: 0, transform: `scale(${1 + 0.08 * clamp01(t / layerSeconds)})`}}>
          <Footage src={footage} from={from} />
        </div>
        <div style={{position: 'absolute', inset: 0, background: 'linear-gradient(90deg, rgba(11,21,48,.88) 0%, rgba(11,21,48,.8) 45%, rgba(11,21,48,0) 72%)'}} />
        <div style={{position: 'absolute', left: content.x, top: 300, width: colW}}>
          <Rise at={a0}>
            <Eyebrow text={eyebrow} color="rgba(255,255,255,.8)" />
          </Rise>
          <Rise at={a1} dy={40} style={{marginTop: 18}}>
            <FitText text={words.slice(0, cut).join(' ')} width={colW} height={lineH} max={T.h1.fontSize} weight={800} lineHeight={1.02} style={{color: C.card, letterSpacing: '-0.02em'}} />
          </Rise>
          <Rise at={a2} dy={40}>
            <FitText text={words.slice(cut).join(' ')} width={colW} height={lineH} max={T.h1.fontSize} weight={800} lineHeight={1.02} style={{color: C.card, letterSpacing: '-0.02em'}} />
          </Rise>
        </div>
      </div>
      {t >= a3 ? (
        <div style={{position: 'absolute', left: 1430 - 330, top: 475 - 330, width: 660, height: 660, borderRadius: 330, background: C.sun, opacity: 0.95 * (1 - fade) * K.ease(clamp01((t - a3) / 0.35)), transform: `scale(${0.6 + 0.4 * K.ease(clamp01((t - a3) / 0.35))})`}} />
      ) : null}
      {t >= a3 ? (
        <div style={{position: 'absolute', left: calLeft, top: calTop, transform: `scale(${big * (0.85 + 0.15 * K.ease(clamp01((t - a3) / 0.4)))})`, transformOrigin: '50% 50%', opacity: clamp01((t - a3) / 0.15)}}>
          <Calendar month={month} size={360} flip={flip} />
        </div>
      ) : null}
    </Stage>
  );
};
