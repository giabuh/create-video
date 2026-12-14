// @vitest-environment jsdom
import {act} from 'react';
import {createRoot} from 'react-dom/client';
import {QueryClient, QueryClientProvider} from '@tanstack/react-query';
import {afterEach, beforeEach, expect, it, vi} from 'vitest';
import type {ProjectNote} from '../../../shared/workspace.ts';
import type {SceneSpec} from '../../../shared/types.ts';
import {SceneTemplateLine} from './SceneTemplateLine.tsx';

const feedback = vi.hoisted(() => ({notes: [] as unknown[], request: vi.fn(async () => true), show: vi.fn()}));
vi.mock('./Feedback.tsx', () => ({useFeedback: () => feedback}));

(globalThis as {IS_REACT_ACT_ENVIRONMENT?: boolean}).IS_REACT_ACT_ENVIRONMENT = true;
const host = document.createElement('div');
document.body.append(host);
const root = createRoot(host);
const qc = new QueryClient({defaultOptions: {queries: {retry: false}}});
const scene: SceneSpec = {id: 's2', motion: [{component: 'scene/Alpha', props: {layout: 'low'}}]};
const show = (sc: SceneSpec = scene) => act(() => root.render(<QueryClientProvider client={qc}><SceneTemplateLine scene={sc} index={1} /></QueryClientProvider>));
const button = (name: string) => [...document.querySelectorAll('button')].find(b => b.textContent?.startsWith(name));
const click = (name: string) => act(() => button(name)!.click());
const settle = () => act(async () => { await new Promise(resolve => setTimeout(resolve, 15)); });

const template = (status: string) => ({
  id: 'Alpha', title: 'Câu mở đầu trên hình quay', ideaTypes: ['opening'], useWhen: '', avoidWhen: '', needs: [], formats: ['doc'], seconds: [3, 7],
  layouts: [{id: 'low', title: 'Chữ nằm dưới'}], status, origin: 'seed', reason: '', at: '', previews: [], lastUsed: null, usedBy: [],
});
let status = 'pending';
let rejectFails = false;
const fetchApi = vi.fn(async (path: string, _options?: RequestInit) => {
  if (path === '/api/scene-templates') return Response.json({templates: [template(status)], styles: [], ideaTypes: []});
  if (path === '/api/scene-templates/Alpha/reject') {
    if (rejectFails) return Response.json({error: 'scene-library.json: locked by tools/scenes.py'}, {status: 500});
    status = 'rejected';
    return Response.json(template('rejected'));
  }
  return new Response(null, {status: 404});
});
beforeEach(() => { vi.stubGlobal('fetch', fetchApi); });
afterEach(() => {
  show({id: 'none'});
  qc.clear();
  fetchApi.mockClear();
  feedback.request.mockClear();
  feedback.notes = [];
  status = 'pending';
  rejectFails = false;
  vi.unstubAllGlobals();
});

it('names the scene template and its layout, marks a new one, and stays empty for a scene without one', async () => {
  show();
  await settle();
  expect(host.textContent).toContain('Mẫu cảnh: Câu mở đầu trên hình quay · Chữ nằm dưới');
  expect(host.textContent).toContain('Mẫu mới');
  expect(host.textContent).not.toContain('Alpha');
  show({id: 's3', say: 'chỉ có lời'});
  await settle();
  expect(host.textContent).toBe('');
});

it('rejects the template, then asks the assistant to redo that scene', async () => {
  show();
  await settle();
  click('Loại mẫu này');
  expect(fetchApi).toHaveBeenCalledTimes(1); // nothing is rejected before the creator confirms
  click('Loại mẫu này');
  await settle();
  const call = fetchApi.mock.calls.find(([p]) => p === '/api/scene-templates/Alpha/reject')!;
  expect(JSON.parse(call[1]!.body as string)).toEqual({reason: ''});
  expect(feedback.request).toHaveBeenCalledTimes(1);
  expect(feedback.request).toHaveBeenCalledWith({label: 'Cảnh 2 · Loại mẫu cảnh', scene: 's2'},
    'Tôi đã loại mẫu cảnh "Câu mở đầu trên hình quay" khỏi thư viện. Hãy dựng lại cảnh này bằng một mẫu cảnh khác.');
  expect(host.textContent).toContain('Đã loại');
  expect(button('Loại mẫu này')).toBeUndefined();
});

it('files the request even when the line is gone before the reject returns, and reports the form opening and leaving', async () => {
  const onForm = vi.fn();
  act(() => root.render(<QueryClientProvider client={qc}><SceneTemplateLine scene={scene} index={1} onForm={onForm} /></QueryClientProvider>));
  await settle();
  click('Loại mẫu này');
  expect(onForm.mock.calls).toEqual([[true]]);
  act(() => button('Loại mẫu này')!.click());
  // the playhead moved on before the server answered (the Editor keys the line by scene)
  act(() => root.render(<QueryClientProvider client={qc}><SceneTemplateLine key="s3" scene={{id: 's3', say: 'cảnh khác'}} index={2} onForm={onForm} /></QueryClientProvider>));
  await settle();
  expect(onForm.mock.calls).toEqual([[true], [false]]);
  expect(fetchApi.mock.calls.some(([p]) => p === '/api/scene-templates/Alpha/reject')).toBe(true);
  expect(feedback.request).toHaveBeenCalledTimes(1);
  expect(feedback.request).toHaveBeenCalledWith({label: 'Cảnh 2 · Loại mẫu cảnh', scene: 's2'}, expect.stringContaining('Câu mở đầu trên hình quay'));
});

it('a failed reject shows a fixed line with a retry and sends nothing', async () => {
  rejectFails = true;
  show();
  await settle();
  click('Loại mẫu này');
  click('Loại mẫu này');
  await settle();
  expect(host.querySelector('[role=alert]')!.textContent).toContain('Chưa loại được mẫu này. Hãy thử lại.');
  expect(host.textContent).not.toContain('scene-library.json');
  expect(feedback.request).not.toHaveBeenCalled();
  rejectFails = false;
  click('Thử lại');
  await settle();
  expect(feedback.request).toHaveBeenCalledTimes(1);
});

it('a rejected template still in the scene offers the request once: waiting, sent, or not yet asked', async () => {
  status = 'rejected';
  show();
  await settle();
  click('Nhờ trợ lý dựng lại cảnh');
  await settle();
  expect(feedback.request).toHaveBeenCalledTimes(1);
  const note: ProjectNote = {id: 'n1', label: 'Cảnh 2 · Loại mẫu cảnh', scene: 's2', text: 'Tôi đã loại mẫu cảnh "Câu mở đầu trên hình quay" khỏi thư viện. Hãy dựng lại cảnh này bằng một mẫu cảnh khác.'};
  feedback.notes = [note];
  show({...scene});
  expect(host.textContent).toContain('Yêu cầu dựng lại cảnh đang chờ gửi.');
  click('Xem và gửi');
  expect(feedback.show).toHaveBeenCalled();
  feedback.notes = [{...note, sent: {chatId: 'c', engine: 'claude', at: 1}}];
  show({...scene});
  expect(host.textContent).toContain('Đã nhờ trợ lý dựng lại cảnh này.');
});
