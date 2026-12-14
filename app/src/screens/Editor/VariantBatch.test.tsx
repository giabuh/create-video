// @vitest-environment jsdom
import {act} from 'react';
import {createRoot} from 'react-dom/client';
import {QueryClient, QueryClientProvider} from '@tanstack/react-query';
import {afterEach, beforeEach, expect, it, vi} from 'vitest';
import {VariantBatch} from './VariantBatch.tsx';

(globalThis as {IS_REACT_ACT_ENVIRONMENT?: boolean}).IS_REACT_ACT_ENVIRONMENT = true;
const host = document.createElement('div');
document.body.append(host);
const root = createRoot(host);
const qc = new QueryClient({defaultOptions: {queries: {retry: false}}});
const variants = ['a', 'b', 'c'].map(slug => ({slug, name: 'Bản ' + slug, pages: ['Page ' + slug], status: 'Đang dựng', published: slug === 'a'}));
const sendTo = vi.fn(async (_slug: string, _text: string) => 'chat');
const sender = {current: {ready: true, slug: 'a', engine: 'codex' as const, chatId: 'chat', send: vi.fn(), sendTo}};
const refresh = vi.fn();
const button = (name: string) => [...document.querySelectorAll('button')].find(b => b.textContent?.startsWith(name))!;
const boxes = () => [...document.querySelectorAll<HTMLInputElement>('input[type=checkbox]')];
const click = (node: HTMLElement) => act(() => node.click());
const settle = () => act(async () => { await new Promise(resolve => setTimeout(resolve, 25)); });
const open = async (name: string) => { click(button(name)); await settle(); };
const setText = (node: HTMLTextAreaElement | HTMLInputElement, value: string) => act(() => {
  Object.getOwnPropertyDescriptor(Object.getPrototypeOf(node), 'value')!.set!.call(node, value);
  node.dispatchEvent(new Event('input', {bubbles: true}));
});
const writes: [string, unknown][] = [];
let templateIn: string | null = null; // the variant whose storyboard uses the pending scene template Alpha
const alpha = {id: 'Alpha', title: 'Câu mở đầu trên hình quay', status: 'pending', layouts: []};
const fetchApi = vi.fn(async (path: string, options: RequestInit) => {
  const slug = path.split('/')[3];
  if (options.method === 'POST') {
    writes.push([path, JSON.parse(String(options.body))]);
    if (slug === 'b') return Response.json({error: 'Vừa có chỉnh sửa'}, {status: 409});
    return Response.json({});
  }
  if (path.endsWith('/script')) return Response.json({
    rev: 'rev-' + slug, script: {status: 'review', beats: [{text: 'Lời đọc ' + slug, onScreen: 'Học ngay'}]},
    check: {warnings: [{message: 'Đọc lại câu cuối'}], errors: slug === 'c' ? [{message: 'Sai giá'}] : []},
  });
  if (path.endsWith('/workflow')) return Response.json({canProduce: true, stages: [{}, {}, {}, {},
    {completed: slug !== 'c', issues: [], tasks: [], summary: 'Không có lỗi'}]});
  if (path.endsWith('/chat-results')) return Response.json({
    audit: {revision: 'draft-' + slug, errors: []}, frames: ['reel-review-001.jpg'], reviewReady: true,
  });
  if (path === '/api/scene-templates') return Response.json({templates: [alpha], styles: [], ideaTypes: []});
  const motion = slug === templateIn ? [{component: 'scene/Alpha', props: {}}] : undefined;
  return Response.json({storyboard: {mtime: 12, data: {scenes: [{id: 'hook', caption: slug === 'b' ? 'Học vào tối thứ Tư' : 'Sáng mai', motion}]}}});
});
beforeEach(() => {
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
  vi.stubGlobal('fetch', fetchApi);
  act(() => root.render(<QueryClientProvider client={qc}>
    <VariantBatch variants={variants} root="a" sender={sender} onRefresh={refresh} />
  </QueryClientProvider>));
});
afterEach(() => {
  act(() => root.render(null));
  qc.clear();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
  writes.length = 0;
  templateIn = null;
});

it('reviews the selected scripts, preserving successes when another script conflicts', async () => {
  expect(fetchApi).not.toHaveBeenCalled();
  await open('Duyệt kịch bản');
  expect(document.body.textContent).toContain('Lời đọc a');
  expect(document.body.textContent).toContain('Đọc lại câu cuối');
  expect(boxes()[2].disabled).toBe(true);
  click(boxes()[0]); click(boxes()[1]);
  await open('Duyệt 2 kịch bản');
  expect(writes).toEqual([['/api/projects/a/script/approve', {rev: 'rev-a'}], ['/api/projects/b/script/approve', {rev: 'rev-b'}]]);
  expect(sendTo.mock.calls.map(([slug]) => slug)).toEqual(['a']);
  expect(document.body.textContent).toContain('Vừa có chỉnh sửa');
  expect(refresh).toHaveBeenCalled();
});

it('finds affected scenes and only sends the change to the chosen video', async () => {
  await open('Cập nhật thông tin');
  expect(document.body.textContent).toContain('Đã đăng');
  setText(document.querySelector('input[type=search]')!, 'toi thu tu');
  expect(document.body.textContent).toContain('Học vào tối thứ Tư');
  expect(document.body.textContent).toContain('1/3');
  setText(document.querySelector('textarea')!, 'Chuyển sang thứ Năm');
  click(boxes()[1]);
  expect(sendTo).not.toHaveBeenCalled();
  await open('Gửi yêu cầu cho 1 video');
  expect(sendTo).toHaveBeenCalledExactlyOnceWith('b', expect.stringContaining('Chuyển sang thứ Năm'));
  expect(writes).toEqual([]);
});

it('requires an explicit decision per checked draft, then submits its exact revision', async () => {
  await open('Xuất video đã kiểm tra');
  expect(document.querySelector('img')?.src).toContain('a/preview/reel-review-001.jpg');
  expect(boxes()[0].disabled).toBe(true);
  act(() => document.querySelectorAll('img')[0].dispatchEvent(new Event('load')));
  act(() => document.querySelectorAll('img')[1].dispatchEvent(new Event('error')));
  expect(boxes()[1].disabled).toBe(true);
  expect(document.body.textContent).toContain('Không tải được ảnh');
  expect(boxes()[2].disabled).toBe(true);
  expect(boxes().some(box => box.checked)).toBe(false);
  click(boxes()[0]);
  expect(writes).toEqual([]);
  await open('Xuất 1 video');
  expect(writes).toEqual([['/api/projects/a/render', {reviewedRevision: 'draft-a'}]]);
  expect(sendTo).not.toHaveBeenCalled();
});

it('lists the new scene templates each export would accept', async () => {
  templateIn = 'a';
  await open('Xuất video đã kiểm tra');
  expect(document.body.textContent).toContain('Video này dùng 1 mẫu cảnh mới.');
  expect(document.body.textContent).toContain('Câu mở đầu trên hình quay');
  expect(fetchApi.mock.calls.filter(([p]) => p === '/api/scene-templates')).toHaveLength(1);
  act(() => document.querySelectorAll('img')[0].dispatchEvent(new Event('load')));
  expect(boxes()[0].disabled).toBe(false);
});

it('does not read the scene library when no export uses a scene template', async () => {
  await open('Xuất video đã kiểm tra');
  expect(document.activeElement).toBe(button('Đóng')); // not the corner close button, whose tooltip would cover it
  expect(fetchApi.mock.calls.some(([p]) => p === '/api/scene-templates')).toBe(false);
  expect(document.body.textContent).not.toContain('mẫu cảnh mới');
});
