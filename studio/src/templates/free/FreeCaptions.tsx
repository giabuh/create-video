import React from 'react';
import {captionUnits} from '../../components/Captions';
import {useActiveChunk} from '../../components/useActiveChunk';
import {fitFontSize, useFontsLoaded} from '../../fit';
import {fontFamily} from '../../fonts';
import {auditRole, useKit} from '../../kit';
import type {CaptionChunk, CaptionStyle} from '../../types';

const LH = 1.28;

export const FreeCaptions: React.FC<{
  chunks: CaptionChunk[];
  highlight: string[];
  style: CaptionStyle;
  boxColor?: string;
}> = ({chunks, highlight, style, boxColor}) => {
  const {safe, content, floor} = useKit();
  const loaded = useFontsLoaded();
  const boxed = !!style.box;
  const {c, pop} = useActiveChunk(chunks);
  if (!c) return null;

  const bandTop = content.y + content.h;
  const bandH = Math.max(80, safe.y + safe.h - bandTop);
  const padX = boxed ? 24 : 0;
  const padY = boxed ? 10 : 0;
  const availW = Math.max(120, safe.w - padX * 2);
  const maxH = Math.min(bandH - padY * 2, style.size * LH * 2 + 1);
  const minSize = Math.ceil(floor);
  const maxSize = Math.max(style.size, minSize);
  const size = loaded
    ? fitFontSize({text: c.text, maxSize, minSize, width: availW, height: maxH, weight: 800, lineHeight: LH})
    : maxSize;
  const units = captionUnits(c.text, highlight);

  return (
    <div
      style={{
        position: 'absolute',
        left: safe.x,
        top: bandTop,
        width: safe.w,
        height: bandH,
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'flex-end',
        alignItems: 'center',
        pointerEvents: 'none',
      }}
    >
      <div
        {...auditRole('caption')}
        style={{
          fontFamily,
          fontWeight: 800,
          fontSize: size,
          lineHeight: LH,
          color: style.color,
          textAlign: 'center',
          maxWidth: safe.w,
          boxSizing: 'border-box',
          opacity: Math.min(1, pop * 3),
          transform: `translateY(${(1 - pop) * 14}px)`,
          ...(boxed
            ? {
                background: boxColor ? `${boxColor}D9` : 'rgba(11, 21, 48, 0.82)',
                padding: `${padY}px ${padX}px`,
                borderRadius: 16,
                boxShadow: '0 8px 28px rgba(0, 0, 0, 0.35)',
              }
            : {
                textShadow: '0 4px 18px rgba(0,0,0,0.85), 0 0 4px rgba(0,0,0,0.9)',
              }),
        }}
      >
        {units.map((u, i) => (
          <React.Fragment key={i}>
            {i > 0 ? ' ' : null}
            <span style={{whiteSpace: 'nowrap', ...(u.mark ? {color: style.highlightColor} : {})}}>{u.text}</span>
          </React.Fragment>
        ))}
      </div>
    </div>
  );
};
