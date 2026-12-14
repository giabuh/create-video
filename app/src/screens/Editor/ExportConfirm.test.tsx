// @vitest-environment jsdom
import {act} from 'react';
import {createRoot} from 'react-dom/client';
import {QueryClient, QueryClientProvider} from '@tanstack/react-query';
import {afterEach, beforeEach, expect, it, vi} from 'vitest';
import type {Storyboard} from '../../../shared/types.ts';
import {qk} from '../../api/hooks.ts';
import {useExportConfirm} from './ExportConfirm.tsx';

(globalThis as {IS_REACT_ACT_ENVIRONMENT?: boolean}).IS_REACT_ACT_ENVIRONMENT = true;
const host = document.createElement('div');
document.body.append(host);
const root = createRoot(host);
const qc = new QueryClient({defaultOptions: {queries: {retry: false}}});
const plain: Storyboard = {scenes: [{id: 's1'}]} as Storyboard;
const withTemplate: Storyboard = {scenes: [{id: 's1', motion: [{component: 'scene/Alpha', props: {layout: 'low'}}]}]} as Storyboard;
const template = (status: string) => ({
  id: 'Alpha', title: 'Câu mở đầu trên hình quay', ideaTypes: ['opening'], useWhen: '', avoidWhen: '', needs: [], formats: ['doc'], seconds: [3, 7],
  layouts: [{id: 'low', title: 'Chữ nằm dưới'}], status, origin: 'seed', reason: '', at: '', previews: [], lastUsed: null, usedBy: [],
});
const start = vi.fn();
let reply: () => Promise<Response> = async () => Response.json({templates: [template('pending')], styles: [], ideaTypes: []});
const fetchApi = vi.fn(async (path: string) => (path === '/api/scene-templates' ? reply() : Response.json({}, {status: 404})));

function Harness({storyboard, stale = []}: {storyboard: Storyboard; stale?: string[]}) {
  const {ask, dialog} = useExportConfirm({storyboard, stale, start});
  return <><button type="button" onClick={ask}>Bấm render</button>{dialog}</>;
}
const show = (storyboard: Storyboard, stale?: string[]) =>
  act(() => root.render(<QueryClientProvider client={qc}><Harness storyboard={storyboard} stale={stale} /></QueryClientProvider>));
const button = (name: string) => [...document.querySelectorAll('button')].find(b => b.textContent?.startsWith(name));
const click = (name: string) => act(() => button(name)!.click());
const settle = () => act(async () => { await new Promise(resolve => setTimeout(resolve, 15)); });
const text = () => document.body.textContent ?? '';

beforeEach(() => { vi.stubGlobal('fetch', fetchApi); });
afterEach(() => {
  act(() => root.render(null));
  qc.clear();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
  reply = async () => Response.json({templates: [template('pending')], styles: [], ideaTypes: []});
});

it('starts at once for a video without scene templates, and never reads the library', async () => {
  show(plain);
  await settle();
  click('Bấm render');
  expect(start).toHaveBeenCalledTimes(1);
  expect(fetchApi).not.toHaveBeenCalled();
});

it('lists the new scene templates first, with focus on Huỷ', async () => {
  show(withTemplate);
  await settle();
  click('Bấm render');
  expect(start).not.toHaveBeenCalled();
  expect(text()).toContain('Câu mở đầu trên hình quay');
  expect(document.activeElement?.textContent).toMatch(/^Huỷ/);
  click('Render');
  expect(start).toHaveBeenCalledTimes(1);
  expect(text()).not.toContain('Câu mở đầu trên hình quay');
});

it('waits while the list loads, then goes on when nothing is new', async () => {
  let release!: () => void;
  reply = () => new Promise(resolve => { release = () => resolve(Response.json({templates: [template('accepted')], styles: [], ideaTypes: []})); });
  show(withTemplate);
  click('Bấm render');
  expect(text()).toContain('Đang tải danh sách mẫu cảnh mới');
  expect(button('Render')!.disabled).toBe(true);
  expect(start).not.toHaveBeenCalled();
  await act(async () => { release(); await new Promise(resolve => setTimeout(resolve, 15)); });
  expect(start).toHaveBeenCalledTimes(1);
  expect(text()).not.toContain('Đang tải danh sách');
});

it('asks with a plain line when the list cannot be read', async () => {
  reply = async () => Response.json({error: 'scene template Alpha: meta.json is not valid JSON'}, {status: 500});
  show(withTemplate);
  await settle();
  click('Bấm render');
  expect(start).not.toHaveBeenCalled();
  expect(text()).toContain('Chưa tải được danh sách mẫu cảnh mới của video này');
  expect(text()).not.toMatch(/meta\.json|Alpha/);
  click('Render');
  expect(start).toHaveBeenCalledTimes(1);
});

it('keeps the voice question when scenes still need a voice', async () => {
  show(withTemplate, ['s1']);
  await settle();
  click('Bấm render');
  expect(text()).toContain('Tạo giọng trước khi render?');
  expect(text()).toContain('Video này dùng 1 mẫu cảnh mới.');
  click('Huỷ');
  expect(start).not.toHaveBeenCalled();
});

it('never starts by itself once the creator is deciding: retry that finds nothing new, or a list that empties', async () => {
  let fail = true;
  reply = async () => (fail ? Response.json({error: 'x'}, {status: 500}) : Response.json({templates: [template('accepted')], styles: [], ideaTypes: []}));
  show(withTemplate);
  await settle();
  click('Bấm render');
  expect(text()).toContain('Chưa tải được danh sách');
  fail = false;
  click('Thử lại');
  await settle();
  expect(start).not.toHaveBeenCalled();
  expect(text()).toContain('Render video này?');
  click('Render');
  expect(start).toHaveBeenCalledTimes(1);
});

it('a list that empties while the dialog is open does not start the export', async () => {
  let status = 'pending';
  reply = async () => Response.json({templates: [template(status)], styles: [], ideaTypes: []});
  show(withTemplate);
  await settle();
  click('Bấm render');
  expect(text()).toContain('Câu mở đầu trên hình quay');
  status = 'accepted';
  await act(async () => { await qc.invalidateQueries(); await new Promise(resolve => setTimeout(resolve, 15)); });
  expect(start).not.toHaveBeenCalled();
  expect(text()).toContain('Render video này?');
});

it('reads the list again when it lacks a template the video uses (made after the list was read)', async () => {
  qc.setQueryData(qk.sceneTemplates, {templates: [], styles: [], ideaTypes: []});
  let release!: () => void;
  reply = () => new Promise(resolve => { release = () => resolve(Response.json({templates: [template('pending')], styles: [], ideaTypes: []})); });
  show(withTemplate);
  await settle();
  click('Bấm render');
  expect(text()).toContain('Đang tải danh sách mẫu cảnh mới');
  expect(button('Render')!.disabled).toBe(true);
  await act(async () => { release(); await new Promise(resolve => setTimeout(resolve, 15)); });
  expect(start).not.toHaveBeenCalled();
  expect(text()).toContain('Câu mở đầu trên hình quay');
});

it('reads a list that lacks a used template only once more, then goes on without it', async () => {
  reply = async () => Response.json({templates: [], styles: [], ideaTypes: []});
  show(withTemplate);
  await settle();
  await settle();
  expect(fetchApi.mock.calls.filter(([p]) => p === '/api/scene-templates')).toHaveLength(2);
  click('Bấm render');
  expect(start).toHaveBeenCalledTimes(1);
});
