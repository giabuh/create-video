import React from 'react';
import {Composition} from 'remotion';
import smoke from '../fixtures/smoke-props.json';
import {Reel} from './Reel';
import {Sample, sampleMeta, type SampleProps} from './samples/Sample';
import type {RenderProps} from './types';

export const RemotionRoot: React.FC = () => (
  <>
  <Composition
    id="Reel"
    component={Reel}
    defaultProps={smoke as unknown as RenderProps}
    durationInFrames={1}
    fps={30}
    width={1080}
    height={1920}
    calculateMetadata={({props}) => ({
      durationInFrames: Math.max(1, Math.ceil(props.totalSeconds * props.fps)),
      fps: props.fps,
      width: props.width,
      height: props.height,
    })}
  />
  {/* effects gallery clips: tools/samples.mjs */}
  <Composition id="Sample" component={Sample} defaultProps={{group: 'transition', name: 'cube'} as SampleProps} durationInFrames={75} fps={30} width={1080} height={1920}
    calculateMetadata={({props}) => sampleMeta(props)} />
  </>
);
