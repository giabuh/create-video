// @vitest-environment jsdom
import {act} from 'react';
import {createRoot} from 'react-dom/client';
import {afterEach, beforeEach, expect, it, vi} from 'vitest';
import {Tabs} from './Tabs.tsx';

(globalThis as {IS_REACT_ACT_ENVIRONMENT?: boolean}).IS_REACT_ACT_ENVIRONMENT = true;
const host = document.createElement('div');
document.body.append(host);
const root = createRoot(host);
const tabs = ['a', 'b', 'c', 'd'].map((value) => ({value, label: 'Tab ' + value}));
const TAB = 150;
let listWidth = 200;
const scroll = new WeakMap<Element, number>();
const isList = (el: Element) => el.getAttribute('role') === 'tablist';
const index = (el: Element) => [...el.parentElement!.children].indexOf(el);
const props: Record<string, PropertyDescriptor> = {
  clientWidth: {configurable: true, get(this: Element) { return isList(this) ? listWidth : TAB; }},
  scrollWidth: {configurable: true, get(this: Element) { return isList(this) ? TAB * tabs.length : TAB; }},
  offsetWidth: {configurable: true, get() { return TAB; }},
  offsetLeft: {configurable: true, get(this: Element) { return isList(this) ? 0 : index(this) * TAB; }},
  scrollLeft: {configurable: true, get(this: Element) { return scroll.get(this) ?? 0; }, set(this: Element, v: number) { scroll.set(this, v); }},
};
const saved = Object.fromEntries(Object.keys(props).map((k) => [k, Object.getOwnPropertyDescriptor(HTMLElement.prototype, k) ?? Object.getOwnPropertyDescriptor(Element.prototype, k)]));
beforeEach(() => {
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
  Object.defineProperties(HTMLElement.prototype, props);
});
afterEach(() => {
  act(() => root.render(null));
  for (const [k, d] of Object.entries(saved)) if (d) Object.defineProperty(HTMLElement.prototype, k, d); else delete (HTMLElement.prototype as unknown as Record<string, unknown>)[k];
  vi.unstubAllGlobals();
  listWidth = 200;
});
const show = (value: string) => act(() => root.render(<Tabs aria-label="Thư viện" value={value} onChange={() => {}} tabs={tabs} />));
const list = () => host.querySelector('[role="tablist"]')!;

it('scrolls an off-screen active tab into view and marks the edge that has more tabs', () => {
  show('d');
  expect(list().scrollLeft).toBe(3 * TAB + TAB - listWidth + 24);
  expect(list().hasAttribute('data-more-start')).toBe(true);
  expect(list().hasAttribute('data-more-end')).toBe(false);
  show('a');
  expect(list().scrollLeft).toBe(0);
  expect(list().hasAttribute('data-more-start')).toBe(false);
  expect(list().hasAttribute('data-more-end')).toBe(true);
});

it('a re-render with a fresh tabs array leaves a strip the creator scrolled alone', () => {
  show('d');
  list().scrollLeft = 10; // the creator scrolled back a little
  act(() => root.render(<Tabs aria-label="Thư viện" value="d" onChange={() => {}} tabs={[...tabs]} />));
  expect(list().scrollLeft).toBe(10);
});

it('a strip that fits does not scroll and shows no cue', () => {
  listWidth = TAB * tabs.length;
  show('d');
  expect(list().scrollLeft).toBe(0);
  expect(list().hasAttribute('data-more-start') || list().hasAttribute('data-more-end')).toBe(false);
});
