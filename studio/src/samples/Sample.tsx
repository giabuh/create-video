// Effects gallery clip (tools/samples.mjs): the real ReelFrame / ScenePresentation / MotionLayer on two library photos.
import React from 'react';
import {AbsoluteFill} from 'remotion';
import {Content, KitProvider, SourceShot, useKit} from '../kit';
import {ReelFrame} from '../components/ReelFrame';
import type {Anim, MediaItem, MotionItem, RenderProps, Scene, Transition} from '../types';
import {EXAMPLES, KIT_EXAMPLES} from './examples';
import '../fonts';

// group 'scene': name = scene template id, props = its meta.json example with the layout to show ("@A"/"@B" = the two sample files)
export type SampleProps = {group: 'transition' | 'anim' | 'motion' | 'kit' | 'scene'; name: string;
  style?: string; seconds?: number; format?: 'doc' | 'ngang'; props?: Record<string, unknown>};

const FPS = 30, TOTAL = 2.5;
const FILE_A = '15-hoc-ve-autocad-tai-tphcm.jpg', FILE_B = '18-hoc-cad-tai-tp-hcm.jpg';
const IMG_A = `library/${FILE_A}`, IMG_B = `library/${FILE_B}`;
// safe zones as tools/reel/platform.py gives them for tiktok (vertical) and youtube (landscape): kit components need them
const SAFE = {doc: {top: 0.1, bottom: 0.22, left: 0.05, right: 0.14}, ngang: {top: 0.05, bottom: 0.05, left: 0.05, right: 0.05}};
const withFiles = (v: unknown): unknown =>
  v === '@A' ? FILE_A : v === '@B' ? FILE_B : Array.isArray(v) ? v.map(withFiles)
    : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, withFiles(x)])) : v;

/** Composition size and length for a sample (Root.tsx calculateMetadata): old groups stay 1080x1920, 2.5 s. */
export const sampleMeta = (p: SampleProps): {durationInFrames: number; width: number; height: number} => {
  const scene = p.group === 'scene';
  const wide = scene && p.format === 'ngang';
  return {durationInFrames: Math.round((scene ? p.seconds ?? TOTAL : TOTAL) * FPS), width: wide ? 1920 : 1080, height: wide ? 1080 : 1920};
};
const media = (src: string, duration: number): MediaItem => ({src, type: 'image', from: 0, start: 0, duration, effect: 'none', aspect: 4 / 3, fit: 'cover'});
const scene = (id: string, start: number, duration: number, src: string, over: Partial<Scene> = {}): Scene => ({
  id, start, duration, voice: null, captions: [], highlight: [], overlay: null, media: [media(src, duration)], motion: [], transition: 'cut', ...over,
});
const layer = (component: string, props: Record<string, unknown>, over: Partial<MotionItem> = {}): MotionItem => ({
  component, props, start: 0, duration: TOTAL, position: 'full', box: null, backdrop: 'scrim', scale: 1, rotate: 0, opacity: 1,
  enter: {type: 'none', duration: 0}, exit: {type: 'none', duration: 0}, keyframes: [], colors: null, ...over,
});

const BRAND: RenderProps['brand'] = {name: 'Demo Academy', logo: null, colors: {primary: '#1E3A8A', accent: '#FFD400', text: '#FFFFFF', background: '#0B1530'}};
const CAPTIONS: RenderProps['captions'] = {font: 'Be Vietnam Pro', size: 64, color: '#FFFFFF', highlightColor: '#FFD400', hide: true};

const build = (sample: SampleProps): RenderProps => {
  const {group, name} = sample;
  let scenes: Scene[];
  let ts = 0.3;
  if (group === 'scene') {
    // the scene template alone on the stage, under the chosen video style
    const {durationInFrames, width, height} = sampleMeta(sample);
    const total = durationInFrames / FPS;
    return {
      template: 'free', fps: FPS, width, height, totalSeconds: total, cta: null, music: null, transitionSeconds: ts,
      scenes: [scene('s1', 0, total, IMG_A, {media: [], motion: [layer(`scene/${name}`, withFiles(sample.props ?? {}) as Record<string, unknown>, {duration: total, backdrop: 'none'})]})],
      brand: BRAND, captions: CAPTIONS, videoStyle: sample.style, safe: SAFE[sample.format ?? 'doc'],
    };
  }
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
    brand: BRAND, captions: CAPTIONS,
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
