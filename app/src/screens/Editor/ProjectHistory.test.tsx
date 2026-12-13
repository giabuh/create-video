// @vitest-environment jsdom
import {act} from 'react';
import {createRoot} from 'react-dom/client';
import {QueryClient, QueryClientProvider} from '@tanstack/react-query';
import {afterEach, beforeEach, expect, it, vi} from 'vitest';
import {ProjectHistory} from './ProjectHistory.tsx';
import {HistorySettings} from '../Settings/HistorySettings.tsx';

(globalThis as {IS_REACT_ACT_ENVIRONMENT?: boolean}).IS_REACT_ACT_ENVIRONMENT = true;
const host = document.createElement('div');
document.body.append(host);
const root = createRoot(host);
const qc = new QueryClient({defaultOptions: {queries: {retry: false}}});
const show = (content: React.ReactNode) => act(() => root.render(<QueryClientProvider client={qc}>{content}</QueryClientProvider>));
const button = (name: string) => [...document.querySelectorAll('button')].find(b =>
  b.getAttribute('aria-label') === name || b.textContent?.startsWith(name))!;
const click = (name: string) => act(() => button(name).click());
const settle = () => act(async () => { await new Promise(resolve => setTimeout(resolve, 15)); });
const fetchApi = vi.fn(async (path: string, _options: RequestInit) => {
  if (path === '/api/history/usage') return Response.json([{slug: 'demo', ordinary: 80, ordinaryBytes: 1000, protected: 2, protectedBytes: 1500, indexBytes: 50}]);
  if (path.endsWith('/history')) return Response.json([{id: 'turn', at: 100, label: 'Sửa cảnh', actor: 'codex', files: ['storyboard.json']}]);
  if (path.includes('?side=')) return Response.json({missing: ['anh.jpg'], parts: [
    {id: 'first', label: 'Câu 1', saved: 'A', current: 'B'}, {id: 'second', label: 'Câu 2', saved: 'C', current: 'D'},
  ]});
  return new Response(null, {status: 204});
});
beforeEach(() => {
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
  vi.stubGlobal('fetch', fetchApi);
});
afterEach(() => {
  show(null);
  qc.clear();
  fetchApi.mockClear();
  vi.unstubAllGlobals();
});

it('loads comparison on demand, warns about missing files and submits only selected content', async () => {
  show(<ProjectHistory slug="demo" />);
  expect(fetchApi).not.toHaveBeenCalled();
  click('Lịch sử thay đổi');
  await settle();
  expect(fetchApi).toHaveBeenCalledTimes(1);
  expect(document.body.textContent).toContain('Codex');
  click('Sửa cảnh');
  await settle();
  expect(document.body.textContent).toContain('anh.jpg');
  expect(button('Khôi phục').disabled).toBe(true);
  act(() => document.querySelectorAll<HTMLInputElement>('input[type=checkbox]')[1].click());
  click('Khôi phục');
  await settle();
  const restore = fetchApi.mock.calls.find(([path]) => path.endsWith('/restore'))!;
  expect(JSON.parse(String(restore[1].body))).toEqual({selected: ['second'], side: 'before'});
  expect(document.querySelector('[role=dialog]')).toBeNull();
});

it('requires confirmation before discarding older ordinary points in settings', async () => {
  show(<HistorySettings />);
  await settle();
  expect(document.body.textContent).toContain('2 mốc đã bảo vệ');
  click('Giữ 50 mốc gần nhất');
  expect(fetchApi).toHaveBeenCalledTimes(1);
  click('Dọn lịch sử');
  await settle();
  const compact = fetchApi.mock.calls.find(([path]) => path.endsWith('/compact'))!;
  expect(JSON.parse(String(compact[1].body))).toEqual({keep: 50});
});
