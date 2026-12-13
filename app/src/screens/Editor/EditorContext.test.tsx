// @vitest-environment jsdom
import {act} from 'react';
import {createRoot} from 'react-dom/client';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import type {ProjectDetail, Storyboard} from '../../../shared/types.ts';

(globalThis as {IS_REACT_ACT_ENVIRONMENT?: boolean}).IS_REACT_ACT_ENVIRONMENT = true;

const h = vi.hoisted(() => ({busy: null as string | null, toast: vi.fn()}));
vi.mock('../../api/chat.ts', () => ({useChatBusy: () => h.busy}));
vi.mock('../../api/hooks.ts', () => ({usePreview: () => ({mutateAsync: () => new Promise(() => {})})}));
vi.mock('../../api/events.ts', () => ({useDoneJobIds: () => ''}));
vi.mock('../../api/autosave.ts', () => ({useAutosave: () => ({state: 'idle', savedAt: null, error: null, dirty: false, flush: async () => {}, retry: async () => {}})}));
vi.mock('../../ui/index.ts', () => ({toast: h.toast}));

const {EditorProvider, useEditor} = await import('./EditorContext.tsx');
type Ctx = ReturnType<typeof useEditor>;

const sb = (caption: string): Storyboard => ({scenes: [{id: 's1', say: 'một', caption}]});
const detail = (caption: string, mtime: number): ProjectDetail => ({storyboard: {data: sb(caption), mtime}, renderProps: {} as never, stale: []} as unknown as ProjectDetail);
let ctx: Ctx;
const Probe = () => { ctx = useEditor(); return null; };
const host = document.createElement('div');
const root = createRoot(host);
const show = (d: ProjectDetail) => act(() => root.render(<EditorProvider slug="p" detail={d}><Probe /></EditorProvider>));
const caption = () => ctx.storyboard.scenes[0].caption;

beforeEach(() => { act(() => root.render(null)); sessionStorage.clear(); h.busy = null; h.toast.mockClear(); });

describe('EditorProvider', () => {
  it('adopts a new preview from CLI Prepare without a storyboard edit or app job', () => {
    show({...detail('A', 1), stale: ['s1']});
    const prepared = detail('A', 1);
    show(prepared);
    expect(ctx.renderProps).toBe(prepared.renderProps);
    expect(ctx.stale).toEqual([]);
    expect(h.toast).not.toHaveBeenCalled();
  });

  it('keeps unsaved independent edits during a running turn and reload', () => {
    show(detail('A', 1));
    h.busy = 'chat1';
    show(detail('A', 1));
    act(() => ctx.update((s) => ({...s, scenes: [{...s.scenes[0], caption: 'X'}]})));
    expect(caption()).toBe('X');
    act(() => root.render(null));
    show(detail('AI', 2));
    expect(caption()).toBe('X');
    expect(h.toast).not.toHaveBeenCalled();
  });

  it('toast Hoàn tác reverts the AI change only while it is still the latest', () => {
    show(detail('A', 1));
    show(detail('AI', 2)); // external change adopted
    expect(caption()).toBe('AI');
    const undoAi = h.toast.mock.calls.at(-1)![0].action.onClick as () => void;
    act(() => ctx.update((s) => ({...s, scenes: [{...s.scenes[0], caption: 'mine'}]})));
    h.toast.mockClear();
    act(() => undoAi());
    expect(caption()).toBe('mine'); // later edit survives
    expect(h.toast).toHaveBeenCalledWith(expect.objectContaining({title: expect.stringContaining('Ctrl+Z')}));
  });

  it('toast Hoàn tác restores the pre-AI storyboard when nothing happened since', () => {
    show(detail('A', 1));
    show(detail('AI', 2));
    const undoAi = h.toast.mock.calls.at(-1)![0].action.onClick as () => void;
    act(() => undoAi());
    expect(caption()).toBe('A');
  });
});
