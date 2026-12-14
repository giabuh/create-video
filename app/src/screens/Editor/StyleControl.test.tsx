// @vitest-environment jsdom
import {act} from 'react';
import {createRoot} from 'react-dom/client';
import {QueryClient, QueryClientProvider} from '@tanstack/react-query';
import {afterEach, beforeEach, expect, it, vi} from 'vitest';
import type {Storyboard} from '../../../shared/types.ts';
import {StyleControl} from './StyleControl.tsx';

const editor = vi.hoisted(() => ({
  slug: 'demo', storyboard: {scenes: []} as unknown,
  save: {dirty: false, state: 'idle', flush: vi.fn(async () => {})},
}));
vi.mock('./EditorContext.tsx', () => ({useEditor: () => editor}));
vi.mock('../../api/chat.ts', () => ({useChatBusy: () => null}));

(globalThis as {IS_REACT_ACT_ENVIRONMENT?: boolean}).IS_REACT_ACT_ENVIRONMENT = true;
const host = document.createElement('div');
document.body.append(host);
const root = createRoot(host);
const qc = new QueryClient({defaultOptions: {queries: {retry: false}}});
const show = (storyboard: Storyboard) => {
  editor.storyboard = storyboard;
  return act(() => root.render(<QueryClientProvider client={qc}><StyleControl /></QueryClientProvider>));
};
const settle = () => act(async () => { await new Promise(resolve => setTimeout(resolve, 15)); });
const trigger = () => host.querySelector('button');
const radios = () => [...document.querySelectorAll<HTMLButtonElement>('[role=radio]')];

let styles = [
  {id: 'dem', title: 'Đêm', description: 'Nền tối.', defaultFor: []},
  {id: 'giay', title: 'Giấy', description: 'Nền sáng.', defaultFor: ['knowledge']},
];
let putFails = false;
const fetchApi = vi.fn(async (path: string, _options?: RequestInit) => {
  if (path === '/api/scene-templates') return Response.json({templates: [], styles, ideaTypes: []});
  if (path === '/api/projects/demo/script') return Response.json({script: {version: 1, status: 'approved', kind: 'knowledge'}, check: null, rev: null, broken: null, titles: {roles: {}, frameworks: {}}});
  if (path === '/api/projects/demo/video-style') return putFails ? Response.json({error: 'ENOENT storyboard.json'}, {status: 500}) : Response.json({mtime: 2, videoStyle: 'giay'});
  return Response.json({});
});
const withScene: Storyboard = {scenes: [{id: 's1', motion: [{component: 'scene/Alpha'}]}], videoStyle: 'dem'};
beforeEach(() => {
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
  vi.stubGlobal('fetch', fetchApi);
});
afterEach(() => {
  act(() => root.render(null));
  qc.clear();
  fetchApi.mockClear();
  editor.save.flush.mockClear();
  putFails = false;
  vi.unstubAllGlobals();
});

it('is absent on a video that carries no style and uses no scene template', async () => {
  await show({scenes: [{id: 's1', say: 'một'}]});
  await settle();
  expect(trigger()).toBeNull();
  expect(fetchApi.mock.calls.some(([p]) => p === '/api/scene-templates')).toBe(false); // an old video does not run the library tool
});

it('lists every style, the default for this kind of video first, and saves a choice after flushing local edits', async () => {
  await show(withScene);
  await settle();
  expect(trigger()!.getAttribute('aria-label')).toBe('Phong cách video: Đêm');
  act(() => trigger()!.click());
  expect(radios().map(r => r.textContent)).toEqual([expect.stringContaining('Giấy'), expect.stringContaining('Đêm')]);
  expect(radios()[1].getAttribute('aria-checked')).toBe('true');
  act(() => radios()[1].click()); // the current style: nothing to save
  await settle();
  expect(editor.save.flush).not.toHaveBeenCalled();
  act(() => radios()[0].click());
  await settle();
  expect(editor.save.flush).toHaveBeenCalledTimes(1);
  const put = fetchApi.mock.calls.find(([p]) => p === '/api/projects/demo/video-style')!;
  expect(put[1]!.method).toBe('PUT');
  expect(JSON.parse(put[1]!.body as string)).toEqual({videoStyle: 'giay'});
});

it('a failed change shows a fixed line with a retry, never the server text', async () => {
  putFails = true;
  await show(withScene);
  await settle();
  act(() => trigger()!.click());
  act(() => radios()[0].click());
  await settle();
  const alert = document.querySelector('[role=alert]')!;
  expect(alert.textContent).toContain('Chưa đổi được phong cách. Hãy thử lại.');
  expect(document.body.textContent).not.toContain('ENOENT');
});

it('with a single style it states the style instead of offering a choice', async () => {
  styles = [styles[1]];
  await show({scenes: [{id: 's1', motion: [{component: 'scene/Alpha'}]}]});
  await settle();
  expect(trigger()!.getAttribute('aria-label')).toBe('Phong cách video: Giấy');
  act(() => trigger()!.click());
  expect(radios()).toHaveLength(1);
  expect(radios()[0].getAttribute('aria-checked')).toBe('true');
  expect(document.body.textContent).toContain('Hiện mới có một phong cách.');
});
