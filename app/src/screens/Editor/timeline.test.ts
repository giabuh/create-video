import {describe, expect, it} from 'vitest';
import type {Config, RenderProps, Storyboard} from '../../../shared/types.ts';
import {createHistory} from './history.ts';
import {dragSpan, feedbackRange, lanes, layerClip, patchLayer, retime, sceneClip, sceneVoice} from './timeline.ts';

const storyboard: Storyboard = {
  scenes: [
    {id: 's1', say: 'đã duyệt', pauseAfter: .5, motion: [{component: 'Label', duration: 2, props: {title: 'Giữ lại'}}]},
    {id: 's2', duration: 2, motion: [{component: 'Photo', at: 'mở đầu'}]},
  ],
  motion: [{component: 'Badge', start: 1.5, duration: 3}],
};

describe('timeline', () => {
  it('derives inherited pauses and speed, while keeping scene overrides', () => {
    const config = {
      defaults: {template: 'free', voice: 'v'}, tts: {speed: 1, pauseAfter: .3},
      templates: {free: {tts: {pauseAfter: .35}}}, voices: {v: {speed: .9}},
    } as unknown as Config;
    expect(sceneVoice(storyboard, {id: 's'}, config)).toEqual({pause: .35, speed: .9});
    expect(sceneVoice({...storyboard, tts: {speed: 1.2}}, storyboard.scenes[0], config)).toEqual({pause: .5, speed: 1.2});
  });
  it('retimes spoken scenes by silence and never cuts voice or changes the approved text', () => {
    const clip = sceneClip(storyboard.scenes[0], {start: 0, duration: 3.5, voice: {duration: 3}}, .5);
    expect(retime(storyboard, clip, 'resize', -4).scenes[0]).toEqual({...storyboard.scenes[0], pauseAfter: 0});
    const estimate = sceneClip(storyboard.scenes[0], {start: 0, duration: 3.5, voice: null}, .5);
    expect(retime(storyboard, estimate, 'resize', .3).scenes[0]).toEqual({...storyboard.scenes[0], pauseAfter: .8});
  });
  it('changes the duration of silent scenes with a positive minimum and supports undo', () => {
    const clip = sceneClip(storyboard.scenes[1], {start: 3.5, duration: 2}, 0);
    const next = retime(storyboard, clip, 'resize', -2);
    expect(next.scenes[1]).toEqual({...storyboard.scenes[1], duration: .05});
    expect(next.scenes[0]).toBe(storyboard.scenes[0]);
    const history = createHistory();
    history.push(storyboard);
    expect(history.undo(next)).toBe(storyboard);
  });
  it('keeps layer starts relative to their own scope and clamps them to available space', () => {
    const clip = layerClip({kind: 'layer', scene: 's1', index: 0}, storyboard.scenes[0].motion![0],
      {start: 0, duration: 2}, {start: 10, duration: 3.5});
    expect(dragSpan(clip, 'move', 10)).toEqual({start: 11.5, duration: 2});
    expect(retime(storyboard, clip, 'move', 10).scenes[0].motion![0]).toEqual({...storyboard.scenes[0].motion![0], start: 1.5});
    expect(retime(storyboard, clip, 'move', -1)).toBe(storyboard);
    const video = layerClip({kind: 'layer', index: 0}, storyboard.motion![0],
      {start: 1.5, duration: 3}, {start: 0, duration: 6});
    expect(retime(storyboard, video, 'resize', 17).motion![0].duration).toBe(4.5);
    expect(patchLayer(storyboard, video.target as {kind:'layer'; index:number}, {opacity: .6}).motion![0]).toEqual({...storyboard.motion![0], opacity: .6});
  });
  it('retains spoken word anchors when trying to move a locked layer', () => {
    const clip = layerClip({kind: 'layer', index: 0, scene: 's2'}, storyboard.scenes[1].motion![0],
      {start: .1, duration: 1}, {start: 3.5, duration: 2});
    expect(retime(storyboard, clip, 'move', .2)).toBe(storyboard);
    expect(retime(storyboard, clip, 'resize', .2)).toBe(storyboard);
  });
  it('packs simultaneous layers into distinct lanes', () => {
    const a = {start: .1, duration: .2}, b = {start: .3, duration: 2}, c = {start: .2, duration: 5};
    expect(lanes([c, b, a])).toEqual([[a, b], [c]]);
  });
  it('positions feedback by absolute time, scene or CTA and skips unrelated notes', () => {
    const props = {totalSeconds: 9, scenes: [{id:'s2', start: 4, duration: 3}], cta: {duration: 2}} as RenderProps;
    expect(feedbackRange({text: 'ok', scene: 's2'}, props)).toEqual({start: 4, duration: 3});
    expect(feedbackRange({text: 'ok', scene: 'cta'}, props)).toEqual({start: 7, duration: 2});
    expect(feedbackRange({text: 'ok', scene: 's2', at: 0}, props)).toEqual({start: 0, duration: 0});
    expect(feedbackRange({text: 'ok', at: 1, until: 13}, props)).toEqual({start: 1, duration: 8});
    expect(feedbackRange({text: 'ok'}, props)).toBeNull();
  });
});
