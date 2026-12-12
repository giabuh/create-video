import {memo, useRef, useState} from 'react';
import {ChevronDown, ChevronUp, CheckCheck, CirclePlay, Film} from 'lucide-react';
import type {VersionInfo} from '../../../shared/types.ts';
import {IconButton, Input, fmtBytes} from '../../ui/index.ts';
import s from './Renders.module.css';

const versionDate = new Intl.DateTimeFormat('vi-VN', {dateStyle: 'short', timeStyle: 'short'});

export const VersionList = memo(function VersionList({hidden, versions, current, onSelect}: {
  hidden: boolean; versions: VersionInfo[]; current: string; onSelect(name: string): void;
}): React.JSX.Element {
  const [query, setQuery] = useState('');
  const list = useRef<HTMLDivElement>(null);
  const term = query.trim().toLocaleLowerCase('vi');
  const matches = !term ? versions : versions.filter(v => [v.name, v.published?.name, v.approved ? 'đã duyệt' : ''].some(value => value?.toLocaleLowerCase('vi').includes(term)));
  const position = matches.findIndex(v => v.name === current);
  const step = (index: number) => {
    const next = matches[index];
    if (!next) return;
    onSelect(next.name);
    list.current?.children[index]?.scrollIntoView({block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'});
  };
  return (
    <section hidden={hidden} className={s.library} aria-label="Danh sách phiên bản">
      <div className={s.row}>
        <h2>Phiên bản ({versions.length})</h2>
        <IconButton size="sm" label="Bản mới hơn" icon={<ChevronUp size={17} />} disabled={position <= 0} onClick={() => step(position - 1)} />
        <IconButton size="sm" label="Bản cũ hơn" icon={<ChevronDown size={17} />} disabled={position < 0 || position >= matches.length - 1} onClick={() => step(position + 1)} />
      </div>
      {(versions.length > 4 || query) && <Input type="search" aria-label="Tìm phiên bản" placeholder="Tìm phiên bản hoặc tên trên Drive" value={query} onChange={e => setQuery(e.target.value)} />}
      <div ref={list} className={s.list}>
        {matches.map(v => {
          const selected = v.name === current;
          const Icon = selected ? CirclePlay : Film;
          return (
            <button key={v.name} type="button" aria-current={selected || undefined} onClick={() => onSelect(v.name)}>
              <Icon size={19} aria-hidden />
              <span><b>{v.name}</b>
                <small>{versionDate.format(v.mtime)} · {fmtBytes(v.bytes)}</small>
                {v.published && <small title={v.published.name}>{v.published.name}</small>}
              </span>
              {v.approved && <CheckCheck className={s.approved} aria-label="Đã duyệt" size={18} />}
            </button>
          );
        })}
        {!matches.length && <p className={s.muted} role="status">Không tìm thấy phiên bản phù hợp.</p>}
      </div>
    </section>
  );
});
