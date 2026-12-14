// @vitest-environment jsdom
import {act} from 'react';
import {createRoot, type Root} from 'react-dom/client';
import {MemoryRouter} from 'react-router';
import {QueryClient, QueryClientProvider} from '@tanstack/react-query';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import type {SceneTemplate, SceneTemplatesResponse} from '../../../shared/sceneTemplates.ts';
import {recipes} from '../../../shared/recipes.ts';
import {RecipesTab} from './RecipesTab.tsx';
import {SceneTemplatesTab, matchScenes, pickPreview, sortScenes, statusCounts} from './SceneTemplatesTab.tsx';

(globalThis as {IS_REACT_ACT_ENVIRONMENT?: boolean}).IS_REACT_ACT_ENVIRONMENT = true;

// Fixtures only: no real scene template or video style id.
const tpl = (id: string, title: string, over: Partial<SceneTemplate> = {}): SceneTemplate => ({
  id, title, ideaTypes: ['opening'], useWhen: 'Một câu ngắn mở video.', avoidWhen: 'Câu dài.', needs: ['footage'], formats: ['doc'], seconds: [3, 6],
  layouts: [{id: 'top', title: 'Chữ ở trên'}, {id: 'low', title: 'Chữ ở dưới'}], status: 'pending', origin: 'seed', reason: '', at: '',
  previews: [], lastUsed: null, usedBy: [], ...over,
});
const library = (): SceneTemplatesResponse => ({
  templates: [
    tpl('Zeta', 'Ánh sáng', {status: 'accepted', lastUsed: 'video-a', usedBy: ['video-a'], previews: [{layout: 'low', style: 'giay', file: 'scene/Zeta~low~giay.mp4'}]}),
    tpl('Bad', 'Bị loại', {status: 'rejected', reason: 'chữ nhỏ'}),
    tpl('Wait', 'Đang chờ', {ideaTypes: ['steps']}),
    tpl('Also', 'Cũng chờ'),
  ],
  styles: [{id: 'giay', title: 'Giấy', description: '', defaultFor: ['ad']}, {id: 'dem', title: 'Đêm', description: '', defaultFor: []}],
  ideaTypes: [{id: 'opening', title: 'Mở đầu', hint: ''}, {id: 'steps', title: 'Các bước', hint: ''}],
});

describe('scene template list logic', () => {
  const {templates, ideaTypes} = library();
  it('puts pending first, then accepted, then rejected, by name inside a group', () => {
    expect(sortScenes(templates).map((t) => t.id)).toEqual(['Also', 'Wait', 'Zeta', 'Bad']);
  });
  it('counts per status', () => expect(statusCounts(templates)).toEqual({all: 4, pending: 2, accepted: 1, rejected: 1}));
  it('searches without diacritics, over names, idea types and layouts, and filters by idea type', () => {
    expect(matchScenes(templates, 'dang cho', '*', ideaTypes).map((t) => t.id)).toEqual(['Wait']);
    expect(matchScenes(templates, 'các bước', '*', ideaTypes).map((t) => t.id)).toEqual(['Wait']);
    expect(matchScenes(templates, '', 'steps', ideaTypes).map((t) => t.id)).toEqual(['Wait']);
    expect(matchScenes(templates, 'không có', '*', ideaTypes)).toEqual([]);
  });
  it('finds the clip of a layout and style', () => {
    expect(pickPreview(templates[0], 'low', 'giay')?.file).toBe('scene/Zeta~low~giay.mp4');
    expect(pickPreview(templates[0], 'low', 'dem')).toBeNull();
    expect(pickPreview(templates[0], 'top', 'giay')).toBeNull();
    expect(pickPreview(templates[0], 'low', null)?.file).toBe('scene/Zeta~low~giay.mp4');
  });
});

let narrow = false;
let host: HTMLElement;
let root: Root;
let calls: {method: string; path: string; body: unknown}[];
type Reply = {status?: number; body: unknown};
let routes: Record<string, () => Reply>;

const tick = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });
const settle = async () => { for (let i = 0; i < 5; i++) await tick(); };
const click = async (el: Element | null | undefined) => { expect(el).toBeTruthy(); await act(async () => { (el as HTMLElement).click(); }); await settle(); };
const button = (text: string) => [...document.body.querySelectorAll('button')].find((b) => (b.firstElementChild?.tagName === 'SPAN' ? b.firstElementChild : b).textContent?.trim() === text); // the app Button keeps its label in its first layer
const rows = () => [...host.querySelectorAll<HTMLButtonElement>('button')].filter((b) => b.querySelector('strong') && !b.closest('aside'));
const detail = () => host.querySelector('aside');
const statusOptions = () => [...host.querySelectorAll('[aria-label="Trạng thái"] button')].map((b) => b.textContent);

async function show(ui: React.ReactNode): Promise<void> {
  const client = new QueryClient({defaultOptions: {queries: {retry: false}}});
  await act(async () => root.render(<QueryClientProvider client={client}><MemoryRouter>{ui}</MemoryRouter></QueryClientProvider>));
  await settle();
}

beforeEach(() => {
  narrow = false;
  calls = [];
  routes = {};
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
  vi.stubGlobal('matchMedia', (q: string) => ({matches: q.includes('max-width') ? narrow : false, addEventListener() {}, removeEventListener() {}}));
  vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit = {}) => {
    const method = init.method ?? 'GET';
    const p = url.replace(/^\/api/, '');
    calls.push({method, path: p, body: init.body ? JSON.parse(init.body as string) : undefined});
    const r = routes[`${method} ${p}`]?.() ?? {status: 404, body: {error: 'not stubbed'}};
    return new Response(JSON.stringify(r.body), {status: r.status ?? 200});
  }));
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => { act(() => root.unmount()); host.remove(); vi.unstubAllGlobals(); });

describe('SceneTemplatesTab', () => {
  it('explains an empty library instead of showing filters', async () => {
    routes['GET /scene-templates'] = () => ({body: {templates: [], styles: [], ideaTypes: []}});
    await show(<SceneTemplatesTab />);
    expect(host.textContent).toContain('Bộ mẫu cảnh đầu tiên đang được chuẩn bị');
    expect(host.querySelector('input')).toBeNull();
  });
  it('offers a retry when the library cannot be read', async () => {
    routes['GET /scene-templates'] = () => ({status: 500, body: {error: 'scene template Alpha: meta.json is not valid JSON'}});
    await show(<SceneTemplatesTab />);
    const failed = host.querySelector('[role="alert"]')!.textContent!;
    expect(failed).toContain('Không tải được thư viện mẫu cảnh');
    expect(failed).not.toMatch(/meta\.json|Alpha/); // whatever the server says, the creator reads a fixed line
    routes['GET /scene-templates'] = () => ({body: library()});
    await click(button('Thử lại'));
    expect(rows()).toHaveLength(4);
  });
  it('lists pending first with counts on the status filter, and opens the first one', async () => {
    routes['GET /scene-templates'] = () => ({body: library()});
    await show(<SceneTemplatesTab />);
    expect(rows().map((r) => r.querySelector('strong')!.textContent)).toEqual(['Cũng chờ', 'Đang chờ', 'Ánh sáng', 'Bị loại']);
    expect(statusOptions()).toEqual(['Tất cả · 4', 'Chờ duyệt · 2', 'Đã duyệt · 1', 'Đã loại · 1']);
    expect(rows()[2].textContent).toContain('Mở đầu · 2 bố cục · Dùng gần nhất: video-a');
    expect(rows()[1].textContent).toContain('Các bước · 2 bố cục · Chưa dùng');
    expect(detail()!.querySelector('h3')!.textContent).toBe('Cũng chờ');
    expect(button('Duyệt')).toBeTruthy();
    expect(button('Loại')).toBeTruthy();
    expect(button('Khôi phục')).toBeUndefined();
  });
  it('shows the clip when there is one and says so when there is none', async () => {
    routes['GET /scene-templates'] = () => ({body: library()});
    await show(<SceneTemplatesTab />);
    expect(detail()!.querySelector('video')).toBeNull();
    expect(detail()!.textContent).toContain('Chưa có clip xem thử');
    await click(rows()[2]);
    const video = detail()!.querySelector('video')!;
    expect(video.getAttribute('src')).toBe('/samples/scene/Zeta~low~giay.mp4');
    expect(video.muted && video.loop).toBe(true);
    expect(button('Chữ ở dưới')!.getAttribute('aria-pressed')).toBe('true'); // the layout that has a clip
    await click(button('Đêm')); // no clip in this style
    expect(detail()!.querySelector('video')).toBeNull();
    expect(detail()!.textContent).toContain('Bố cục này chưa được dựng clip với phong cách đang chọn');
    expect(detail()!.querySelector('a[href="/p/video-a"]')).toBeTruthy();
    expect(button('Duyệt')).toBeUndefined(); // accepted: only "Loại"
    expect(button('Loại')).toBeTruthy();
  });
  it('a failed accept keeps the status and offers a retry that can succeed', async () => {
    routes['GET /scene-templates'] = () => ({body: library()});
    routes['POST /scene-templates/Also/accept'] = () => ({status: 409, body: {error: 'Không ghi được scene-library.json.'}});
    await show(<SceneTemplatesTab />);
    await click(button('Duyệt'));
    const alert = detail()!.querySelector('[role="alert"]')!;
    expect(alert.textContent).toContain('Chưa duyệt được mẫu này.');
    expect(alert.textContent).not.toMatch(/scene-library|vẫn như cũ/); // no file names, and no claim about a state it cannot know
    expect(statusOptions()[1]).toBe('Chờ duyệt · 2');
    expect(button('Duyệt')).toBeTruthy();
    routes['POST /scene-templates/Also/accept'] = () => ({body: {...library().templates[3], status: 'accepted'}});
    await click([...alert.querySelectorAll('button')].find((b) => b.textContent?.includes('Thử lại')));
    expect(detail()!.querySelector('[role="alert"]')).toBeNull();
    expect(statusOptions()).toEqual(['Tất cả · 4', 'Chờ duyệt · 1', 'Đã duyệt · 2', 'Đã loại · 1']);
    expect(detail()!.querySelector('h3')!.textContent).toBe('Cũng chờ');
    expect(button('Duyệt')).toBeUndefined();
    expect(calls.filter((c) => c.method === 'POST')).toHaveLength(2);
  });
  it('rejects with an optional reason and restores a rejected template', async () => {
    routes['GET /scene-templates'] = () => ({body: library()});
    routes['POST /scene-templates/Also/reject'] = () => ({body: {...library().templates[3], status: 'rejected'}});
    routes['POST /scene-templates/Also/restore'] = () => ({body: library().templates[3]});
    await show(<SceneTemplatesTab />);
    await click(button('Loại'));
    const input = detail()!.querySelector<HTMLInputElement>('input')!;
    expect(input.required).toBe(false);
    await click(button('Loại mẫu này'));
    expect(calls.at(-1)).toEqual({method: 'POST', path: '/scene-templates/Also/reject', body: {reason: ''}});
    expect(detail()!.querySelector('h3')!.textContent).toBe('Cũng chờ');
    expect(button('Loại')).toBeUndefined();
    await click(button('Khôi phục'));
    expect(calls.at(-1)!.path).toBe('/scene-templates/Also/restore');
    expect(button('Duyệt')).toBeTruthy();
  });
  it('on a phone the list comes first and a row opens the detail as its own view', async () => {
    narrow = true;
    routes['GET /scene-templates'] = () => ({body: library()});
    await show(<SceneTemplatesTab />);
    expect(detail()).toBeNull();
    expect(rows()).toHaveLength(4);
    expect(host.querySelector('[aria-label="Trạng thái"]')!.getAttribute('role')).toBe('combobox'); // a menu: every status is reachable
    await click(rows()[0]);
    expect(detail()!.querySelector('h3')!.textContent).toBe('Cũng chờ');
    expect(host.querySelector('input[type="search"]')).toBeNull();
    expect(button('Duyệt')).toBeTruthy();
    await click(button('Danh sách mẫu'));
    expect(detail()).toBeNull();
    expect(rows()).toHaveLength(4);
  });
});

describe('RecipesTab likes', () => {
  const [first, second] = recipes;
  it('toggles a like through the API and filters to the liked ones', async () => {
    routes['GET /recipes/likes'] = () => ({body: {liked: [second.id]}});
    routes[`PUT /recipes/likes/${first.id}`] = () => ({body: {liked: [second.id, first.id]}});
    await show(<RecipesTab />);
    expect(button('Đã thích · 1')).toBeTruthy();
    expect(detail()!.querySelector('h3')!.textContent).toBe(first.title);
    await click(button('Thích'));
    expect(calls.at(-1)).toEqual({method: 'PUT', path: `/recipes/likes/${first.id}`, body: {liked: true}});
    expect(button('Đã thích')!.getAttribute('aria-pressed')).toBe('true');
    await click(button('Đã thích · 2'));
    expect(rows().map((r) => r.querySelector('strong')!.textContent)).toEqual([first.title, second.title]);
  });
  it('a failed like goes back to what it was', async () => {
    routes['GET /recipes/likes'] = () => ({body: {liked: []}});
    await show(<RecipesTab />);
    await click(button('Thích')); // PUT is not stubbed -> 404
    expect(button('Thích')!.getAttribute('aria-pressed')).toBe('false');
    expect(button('Đã thích · 0')).toBeTruthy();
  });
});
