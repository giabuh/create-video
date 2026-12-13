// @vitest-environment jsdom
import {act} from 'react';
import {createRoot} from 'react-dom/client';
import {afterEach, describe, expect, it, vi} from 'vitest';
import type {Storyboard} from '../../../shared/types.ts';
import {ScenePanel} from './ScenePanel.tsx';

(globalThis as {IS_REACT_ACT_ENVIRONMENT?: boolean}).IS_REACT_ACT_ENVIRONMENT = true;

let sb: Storyboard = {scenes: [{id: 's1', say: 'một', caption: 'A'}, {id: 's2', say: 'hai', caption: 'B'}]};
const update = vi.fn((fn: (s: Storyboard) => Storyboard) => { sb = fn(sb); });
const host = document.createElement('div');
document.body.append(host);
const root = createRoot(host);
const onSelect = vi.fn();
const show = (id: string) => act(() => root.render(<ScenePanel storyboard={sb} id={id} update={update} onSelect={onSelect} />));
const click = (el: Element | null | undefined) => act(() => { (el as HTMLElement).click(); });
const byText = (t: string) => [...document.body.querySelectorAll('button')].find((b) => b.textContent === t || b.getAttribute('aria-label') === t);

afterEach(() => { sb = {scenes: [{id: 's1', say: 'một', caption: 'A'}, {id: 's2', say: 'hai', caption: 'B'}]}; update.mockClear(); onSelect.mockClear(); });

describe('ScenePanel', () => {
  it('protects narration and scene order when the project has a script', () => {
    act(() => root.render(<ScenePanel storyboard={sb} id="s1" update={update} scripted />));
    expect(host.querySelector<HTMLTextAreaElement>('textarea[aria-label="Lời đọc"]')!.readOnly).toBe(true);
    expect(host.querySelector<HTMLTextAreaElement>('textarea[aria-label="Chữ hiện trên màn hình"]')!.readOnly).toBe(false);
    expect(byText('Dời xuống')).toBeUndefined();
    expect(byText('Nhân đôi')).toBeUndefined();
    expect(byText('Xoá cảnh')).toBeUndefined();
  });
  it('editing the caption goes through update()', () => {
    show('s2');
    const ta = host.querySelector<HTMLTextAreaElement>('textarea[aria-label="Chữ hiện trên màn hình"]')!;
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(ta, 'B2');
      ta.dispatchEvent(new Event('input', {bubbles: true}));
    });
    expect(update).toHaveBeenCalledOnce();
    expect(sb.scenes[1].caption).toBe('B2');
  });
  it('duplicate inserts a copy with a new id right after', () => {
    show('s1');
    click(byText('Nhân đôi'));
    expect(sb.scenes.map((s) => s.id)).toEqual(['s1', 's3', 's2']);
    expect(sb.scenes[1].say).toBe('một');
    expect(onSelect).toHaveBeenCalledWith('s3');
  });
  it('delete asks for confirmation first', () => {
    show('s1');
    click(byText('Xoá cảnh'));
    expect(sb.scenes).toHaveLength(2);
    click([...document.querySelectorAll('[role=dialog] button')].find((b) => b.textContent?.startsWith('Xoá')));
    expect(sb.scenes.map((s) => s.id)).toEqual(['s2']);
    expect(onSelect).toHaveBeenCalledWith('s2');
  });
  it('move down reorders', () => {
    show('s1');
    click(byText('Dời xuống'));
    expect(sb.scenes.map((s) => s.id)).toEqual(['s2', 's1']);
    expect(onSelect).toHaveBeenCalledWith('s1');
  });
});
