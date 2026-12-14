import {expect, it} from 'vitest';
import type {SceneTemplate, VideoStyleInfo} from '../../../shared/sceneTemplates.ts';
import {orderStyles, stylePreview} from './StyleChoices.tsx';

const styles: VideoStyleInfo[] = [
  {id: 'dem', title: 'Đêm', description: '', defaultFor: []},
  {id: 'giay', title: 'Giấy', description: '', defaultFor: ['knowledge']},
  {id: 'sang', title: 'Sáng rõ', description: '', defaultFor: ['ad', 'knowledge']},
];

it('lists every style, the defaults for the kind of video first', () => {
  expect(orderStyles(styles, 'knowledge').map((s) => s.id)).toEqual(['giay', 'sang', 'dem']);
  expect(orderStyles(styles, 'ad').map((s) => s.id)).toEqual(['sang', 'dem', 'giay']);
  expect(orderStyles(styles, undefined).map((s) => s.id)).toEqual(['dem', 'giay', 'sang']);
});

it('previews a style with any clip rendered in it', () => {
  const t = (previews: SceneTemplate['previews']) => ({previews}) as SceneTemplate;
  const templates = [t([{layout: 'low', style: 'dem', file: 'scene/A~low~dem.mp4'}]), t([{layout: 'band', style: 'giay', file: 'scene/B~band~giay.mp4'}])];
  expect(stylePreview(templates, 'giay')?.file).toBe('scene/B~band~giay.mp4');
  expect(stylePreview(templates, 'sang')).toBeNull();
});
