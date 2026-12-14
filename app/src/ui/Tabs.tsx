import {useLayoutEffect, useRef, useState} from 'react';
import {Tabs as RTabs} from 'radix-ui';
import s from './Tabs.module.css';

export function Tabs<T extends string>({value, onChange, tabs, ...aria}: {
  value: T; onChange(v: T): void; tabs: {value: T; label: string; badge?: React.ReactNode}[]; 'aria-label': string;
}): React.JSX.Element {
  const list = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState<{x: number; w: number} | null>(null);
  // a strip wider than the screen scrolls: the active tab is brought into view, and a faded edge shows there is more
  const [more, setMore] = useState({start: false, end: false});
  const scrolledTo = useRef<T | null>(null); // callers pass a fresh tabs array each render: scroll only when the tab changes
  useLayoutEffect(() => {
    const r = list.current;
    if (!r) return;
    const edges = () => {
      const start = r.scrollLeft > 1, end = r.scrollLeft + r.clientWidth < r.scrollWidth - 1;
      setMore((m) => (m.start === start && m.end === end ? m : {start, end}));
    };
    const measure = () => {
      const el = r.querySelector<HTMLElement>('[data-state="active"]');
      if (el) setBox((b) => (b && b.x === el.offsetLeft && b.w === el.offsetWidth ? b : {x: el.offsetLeft, w: el.offsetWidth}));
      edges();
    };
    const el = r.querySelector<HTMLElement>('[data-state="active"]');
    if (el && scrolledTo.current !== value && r.scrollWidth > r.clientWidth) {
      scrolledTo.current = value;
      const pad = 24; // keep a little of the neighbour visible, so the strip still reads as scrollable
      if (el.offsetLeft < r.scrollLeft) r.scrollLeft = Math.max(0, el.offsetLeft - pad);
      else if (el.offsetLeft + el.offsetWidth > r.scrollLeft + r.clientWidth) r.scrollLeft = el.offsetLeft + el.offsetWidth - r.clientWidth + pad;
    }
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(r);
    Array.from(r.children).forEach((c) => ro.observe(c)); // tab widths change with text size even when the list does not
    r.addEventListener('scroll', edges, {passive: true});
    return () => { ro.disconnect(); r.removeEventListener('scroll', edges); };
  }, [value, tabs]);
  return (
    <RTabs.Root value={value} onValueChange={(v) => onChange(v as T)}>
      <RTabs.List ref={list} className={s.list} aria-label={aria['aria-label']} data-more-start={more.start || undefined} data-more-end={more.end || undefined}>
        {tabs.map((t) => <RTabs.Trigger key={t.value} value={t.value} className={s.tab}>{t.label}{t.badge}</RTabs.Trigger>)}
        {box && <span className={s.ind} style={{width: box.w, transform: `translateX(${box.x}px)`}} aria-hidden />}
      </RTabs.List>
    </RTabs.Root>
  );
}
