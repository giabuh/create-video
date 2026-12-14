import {describe, expect, it} from 'vitest';
import type {Job} from '../../shared/types.ts';
import {qk} from './hooks.ts';
import {isLive, keysForPath, mergeJobs, voiceToast} from './events.ts';

const job = (id: string, state: Job['state']): Job => ({id, kind: 'render', lane: 'render', project: null, label: id, ref: null, state, progress: null, step: '', startedAt: 1, endedAt: null, etaSeconds: null, log: [], result: null, error: null, cancellable: true});

describe('mergeJobs', () => {
  it('server state wins and reports jobs that finished while offline', () => {
    const {next, finished} = mergeJobs(new Map([['a', job('a', 'running')], ['b', job('b', 'done')], ['c', job('c', 'running')]]), [job('a', 'done'), job('d', 'running')]);
    expect(next.get('a')?.state).toBe('done');
    expect(finished.map((f) => f.job.id)).toEqual(['a']);
    expect(next.has('b')).toBe(true); // finished local job kept
    expect(next.has('c')).toBe(false); // live local job the server no longer knows: dropped
    expect(next.get('d')?.state).toBe('running');
  });
});

describe('keysForPath', () => {
  it('script and terminal progress updates refresh the project workflow', () => {
    expect(keysForPath('projects/p/script.json')).toEqual([qk.script('p'), [...qk.projects,'home'], qk.workflow('p')]);
    expect(keysForPath('projects/p/workflow.json')).toEqual([qk.workflow('p')]);
  });

  it('skips render chunks, temp files and TTS audio, keeps real project files', () => {
    for (const f of ['reel-v3.tmp.mp4', 'reel-v3.tmp.mp4.part', 'a.aac', 'b.ts', 'audio/x.wav', 'audio/x.words.json']) expect(keysForPath(`projects/p/${f}`)).toEqual([]);
    for (const f of ['storyboard.json', 'reel-v3.mp4', 'timings.json']) expect(keysForPath(`projects/p/${f}`)).toEqual([qk.project('p'), qk.projects, qk.workflow('p')]);
    expect(keysForPath('projects')).toHaveLength(1);
  });

  it('a scene template made or decided outside the app refreshes the scene template list', () => {
    expect(keysForPath('scene-library.json')).toEqual([qk.sceneTemplates]);
    expect(keysForPath('studio/src/scenes/Alpha/meta.json')).toEqual([qk.templates, qk.sceneTemplates]);
    expect(keysForPath('studio/src/scenes/Alpha')).toEqual([qk.templates, qk.sceneTemplates]);
    expect(keysForPath('studio/src/motion/X.tsx')).toEqual([qk.templates]);
    expect(keysForPath('studio/src/videos/v/Scene.tsx')).toEqual([qk.templates, qk.workflow('v')]);
    expect(keysForPath('studio/node_modules/x.js')).toEqual([]);
  });
});

describe('isLive', () => {
  it('is queued or running only', () => {
    expect((['queued', 'running', 'done', 'failed', 'cancelled'] as const).map((s) => isLive(job('a', s)))).toEqual([true, true, false, false, false]);
  });
});

describe('voiceToast', () => {
  it('lists per-scene TTS warnings, plain success without them', () => {
    expect(voiceToast({warnings: ['s1: giọng đọc có thể sai, đã thử 3 lần']})).toMatchObject({description: 's1: giọng đọc có thể sai, đã thử 3 lần'});
    expect(voiceToast({warnings: []})).toEqual({title: 'Đã tạo giọng', tone: 'success'});
    expect(voiceToast({})).toEqual({title: 'Đã tạo giọng', tone: 'success'});
  });
});
