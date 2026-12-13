// @remotion/media Video when rendering, OffthreadVideo in Studio preview
import React from 'react';
import {OffthreadVideo, useRemotionEnvironment, type OnVideoFrame} from 'remotion';
import {Video} from '@remotion/media';

export const ReelVideo: React.FC<{src: string; playbackRate?: number; trimBefore: number; objectFit: 'contain' | 'cover'; style: React.CSSProperties; onVideoFrame?: OnVideoFrame}> = (p) => {
  const env = useRemotionEnvironment();
  return env.isRendering
    ? <Video src={p.src} playbackRate={p.playbackRate} muted trimBefore={p.trimBefore} objectFit={p.objectFit} style={p.style} onVideoFrame={p.onVideoFrame} />
    : <OffthreadVideo src={p.src} playbackRate={p.playbackRate} muted trimBefore={p.trimBefore} style={{...p.style, objectFit: p.objectFit}} />;
};
