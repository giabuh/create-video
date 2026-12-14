import React from 'react';
import {AbsoluteFill, staticFile} from 'remotion';
import {Credit, Footage, itemsAtShape, useKit, useSeconds} from '../../kit';
import {media, num, z, type MotionProps} from '../../motion/schema';
import {C, clamp01} from './style';

/** Full-bleed bright footage: hard cut in with a 6-frame punch (1.05 -> 1), slow push-in, no scrim, no blur. */
export const ShotSchema = z.object({
  src: media('Tư liệu'),
  from: num('Điểm vào'),
  focus: num('Tâm ngang'),
  focusY: num('Tâm dọc').default(0.5),
  ...itemsAtShape, // itemsAt[0] = the spoken word where the next shot cuts in; this one stops there
});

export const Shot: React.FC<MotionProps<typeof ShotSchema>> = ({brand, src, from, focus, focusY, itemTimes, layerSeconds}) => {
  const t = useSeconds();
  const {content} = useKit();
  const cut = itemTimes?.[0];
  // Keep the corner logo sized during the full-screen graphic after the footage cuts out.
  const logoStyle = brand.logo ? <style data-sv-facebook-logo="">{`
    div:has(style[data-sv-facebook-logo]) > div > img[src="${staticFile(brand.logo)}"] {
      content: url("${staticFile("brands/demo/sao-viet-marketing.png")}");
      width: 360px !important;
      top: 40px !important;
    }
  `}</style> : null;
  if (cut !== undefined && t >= cut) return logoStyle;
  const dur = Math.max(0.5, Math.min(layerSeconds, cut ?? layerSeconds));
  const punch = 1 + 0.05 * (1 - clamp01(t / 0.2)) ** 2;
  const scale = (1 + 0.06 * clamp01(t / dur)) * punch;
  return (
    <AbsoluteFill style={{overflow: 'hidden', background: C.ink}}>
      {logoStyle}
      <AbsoluteFill style={{transform: `scale(${scale})`}}>
        <Footage src={src} from={from} focus={[focus, focusY]} credit="none" />
      </AbsoluteFill>
      <Credit src={src} style={{position: 'absolute', left: content.x, top: content.y + content.h + 6, zIndex: 5}} />
    </AbsoluteFill>
  );
};
