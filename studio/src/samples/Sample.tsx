// Effects gallery clip (tools/samples.mjs): the real ReelFrame / ScenePresentation / MotionLayer on two library photos.
import React from 'react';
import {AbsoluteFill} from 'remotion';
import {Content, KitProvider, SourceShot, useKit} from '../kit';
import {ReelFrame} from '../components/ReelFrame';
import type {Anim, MediaItem, MotionItem, RenderProps, Scene, Transition} from '../types';
import {EXAMPLES, KIT_EXAMPLES} from './examples';
import '../fonts';

export type SampleProps = {group: 'transition' | 'anim' | 'motion' | 'kit'; name: string};

const FPS = 30, TOTAL = 2.5;
const IMG_A = 'library/15-hoc-ve-autocad-tai-tphcm.jpg', IMG_B = 'library/18-hoc-cad-tai-tp-hcm.jpg';
const media = (src: string, duration: number): MediaItem => ({src, type: 'image', from: 0, start: 0, duration, effect: 'none', aspect: 4 / 3, fit: 'cover'});
const scene = (id: string, start: number, duration: number, src: string, over: Partial<Scene> = {}): Scene => ({
  id, start, duration, voice: null, captions: [], highlight: [], overlay: null, media: [media(src, duration)], motion: [], transition: 'cut', ...over,
});
const layer = (component: string, props: Record<string, unknown>, over: Partial<MotionItem> = {}): MotionItem => ({
  component, props, start: 0, duration: TOTAL, position: 'full', box: null, backdrop: 'scrim', scale: 1, rotate: 0, opacity: 1,
  enter: {type: 'none', duration: 0}, exit: {type: 'none', duration: 0}, keyframes: [], colors: null, ...over,
});

const build = ({group, name}: SampleProps): RenderProps => {
  let scenes: Scene[];
  let ts = 0.3;
  if (group === 'transition') {
    // the change lands near the middle (0.9s + 0.7s) so the loop reads well
    ts = 0.7;
    scenes = [
      scene('s1', 0, 0.9, IMG_A, {overlay: {text: 'CẢNH 1', position: 'center'}}),
      scene('s2', 0.9, TOTAL - 0.9, IMG_B, {transition: name as Transition, overlay: {text: 'CẢNH 2', position: 'center'}}),
    ];
  } else if (group === 'anim') {
    const enter: Anim = {type: name as Anim['type'], duration: 0.7};
    scenes = [scene('s1', 0, TOTAL, IMG_A, {motion: [layer('Text', {text: 'Học tin học cấp tốc', size: 110, background: '#1E3A8A'},
      {start: 0.8, duration: TOTAL - 0.8, position: 'center', enter, exit: {type: 'fade', duration: 0.25}})]})];
  } else if (group === 'kit') {
    scenes = [];
  } else {
    const props = EXAMPLES[name];
    if (!props) throw new Error(`No example props for motion card "${name}" — add it to studio/src/samples/examples.ts`);
    scenes = [scene('s1', 0, TOTAL, IMG_A, {motion: [layer(name, props)]})];
  }
  const kit = group === 'kit' ? KIT_EXAMPLES[name] : undefined;
  if (group === 'kit' && !kit) throw new Error(`No example for kit component "${name}" — add it to KIT_EXAMPLES in studio/src/samples/examples.ts`);
  return {
    ...(kit ? {safe: {top: 0.1, bottom: 0.22, left: 0.05, right: 0.14}, captionBand: 0.12, mediaMeta: {[String(kit.props.src)]: kit.meta}} : {}),
    template: 'free', fps: FPS, width: 1080, height: 1920, totalSeconds: TOTAL, scenes, cta: null, music: null, transitionSeconds: ts,
    brand: {name: 'Demo Academy', logo: null, colors: {primary: '#1E3A8A', accent: '#FFD400', text: '#FFFFFF', background: '#0B1530'}},
    captions: {font: 'Be Vietnam Pro', size: 64, color: '#FFFFFF', highlightColor: '#FFD400', hide: true},
  };
};

// Kit components take their media through props and mediaMeta; drawn on a plain stage inside the content zone.
const KIT: Record<string, React.FC<Record<string, unknown>>> = {
  SourceShot: (props) => {
    const {content} = useKit();
    return <SourceShot {...(props as React.ComponentProps<typeof SourceShot>)} style={{width: content.w}} />;
  },
};

export const Sample: React.FC<SampleProps> = (props) => {
  const p = build(props);
  if (props.group === 'kit') {
    const Kit = KIT[props.name];
    if (!Kit) throw new Error(`Kit component "${props.name}" has no sample renderer in studio/src/samples/Sample.tsx`);
    return (
      <KitProvider p={p}>
        <AbsoluteFill style={{background: '#F4F1EA'}}>
          <Content><div style={{display: 'flex', alignItems: 'center', height: '100%'}}><Kit {...KIT_EXAMPLES[props.name].props} /></div></Content>
        </AbsoluteFill>
      </KitProvider>
    );
  }
  return (
    <KitProvider p={p}>
      <ReelFrame p={p} captions={() => null} empty={() => null} logo={false} />
    </KitProvider>
  );
};
