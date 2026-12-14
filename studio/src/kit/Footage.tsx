import React from 'react';
import {Img, staticFile, useVideoConfig} from 'remotion';
import {ReelVideo} from '../components/ReelVideo';
import {fontFamily} from '../fonts';
import {useKit} from './context';

const VIDEO_EXT = /\.(mp4|mov|m4v|mkv|webm|avi|3gp)$/i;

export const Credit: React.FC<{src: string; style?: React.CSSProperties}> = ({src, style}) => {
  const {mediaMeta, floor} = useKit();
  const meta = mediaMeta[src];
  if (!meta?.sourceUrl) return null;
  // a source shot (tools/sources.py shot) credits its publisher; other web media credit author and licence
  const label = meta.license === 'Quotation' ? `Nguồn: ${meta.author ?? ''}` : `Ảnh: ${[meta.author, meta.license].filter(Boolean).join(' · ')}`;
  const size = Math.ceil(floor);
  return (
    <div
      data-audit-role="credit"
      data-credit-for={src}
      style={{
        display: 'inline-block',
        padding: '4px 12px',
        borderRadius: 8,
        background: 'rgba(11, 21, 48, 0.78)',
        color: '#FFFFFF',
        fontFamily,
        fontWeight: 600,
        fontSize: size,
        lineHeight: 1.2,
        whiteSpace: 'nowrap',
        ...style,
      }}
    >
      {label}
    </div>
  );
};

export const Footage: React.FC<{
  src: string;
  from?: number;
  focus?: [number, number];
  credit?: 'inside' | 'none';
  style?: React.CSSProperties;
}> = ({src, from = 0, focus = [0.5, 0.5], credit = 'inside', style}) => {
  const {mediaMeta} = useKit();
  const {fps} = useVideoConfig();
  const meta = mediaMeta[src];
  const isVideo = meta ? meta.type === 'video' : VIDEO_EXT.test(src);
  const url = staticFile(`library/${src}`);
  const mediaStyle: React.CSSProperties = {
    width: '100%',
    height: '100%',
    objectFit: 'cover',
    objectPosition: `${focus[0] * 100}% ${focus[1] * 100}%`,
    display: 'block',
  };

  return (
    <div
      data-media-src={src}
      style={{position: 'relative', width: '100%', height: '100%', overflow: 'hidden', ...style}}
    >
      {isVideo ? (
        <ReelVideo src={url} trimBefore={Math.round(from * fps)} objectFit="cover" style={mediaStyle} />
      ) : (
        <Img src={url} style={mediaStyle} />
      )}
      {credit !== 'none' && meta?.sourceUrl && (
        <Credit src={src} style={{position: 'absolute', left: 12, bottom: 12}} />
      )}
    </div>
  );
};
