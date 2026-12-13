// ducks under the voice (see duck.ts), fades out at the end
import React from 'react';
import {Sequence, staticFile, useVideoConfig} from 'remotion';
import {Audio} from '@remotion/media';
import type {Music, Scene} from '../types';
import {duckSpans, musicVolumeAt} from './duck';

export const MusicTrack: React.FC<{music: Music; scenes: Scene[]; total: number}> = ({music, scenes, total}) => {
  const {fps} = useVideoConfig();
  const spans = React.useMemo(() => duckSpans(scenes), [scenes]);
  const offset = music.offsetFrames ?? 0;
  const track = <Audio src={staticFile(music.src)} loop loopVolumeCurveBehavior="extend"
    volume={(f: number) => musicVolumeAt((f - offset) / fps, music, spans, total)} />;
  return offset ? <Sequence from={-offset} layout="none">{track}</Sequence> : track;
};
