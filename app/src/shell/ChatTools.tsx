import {useEffect, useState} from 'react';
import {useQuery, useQueryClient} from '@tanstack/react-query';
import {Archive, ArchiveRestore, ArrowDown, ArrowUp, Check, GitFork, Pencil, Pin, PinOff, Play, Search, X} from 'lucide-react';
import type {ChatMeta, Engine, QueuedMessage, VersionInfo} from '../../shared/types.ts';
import {api} from '../api/client.ts';
import {chatKeys, useChatRuns} from '../api/chat.ts';
import {Button, Dialog, IconButton, Select, toast} from '../ui/index.ts';
import s from './ChatPanel.module.css';

export function report(err: unknown) {
  toast({title: 'Không thực hiện được', description: err instanceof Error ? err.message : String(err), tone: 'error'});
}
export const engineName = (e: Engine) => (e === 'claude' ? 'Claude' : 'Codex');
export function Clock({since}: {since: number}) {
  const [now, set] = useState(Date.now);
  useEffect(() => {
    const h = setInterval(() => set(Date.now()), 1000);
    return () => clearInterval(h);
  }, []);
  const n = Math.max(0, Math.floor((now - since) / 1000));
  return (
    <span>
      {Math.floor(n / 60)}:{String(n % 60).padStart(2, '0')}
    </span>
  );
}

export function History({
  slug,
  pick,
  onClose,
  fork,
}: {
  slug: string | null;
  pick: (id: string) => void;
  onClose: () => void;
  fork: (id: string, e: Engine) => void;
}) {
  const qc = useQueryClient(),
    runs = useChatRuns();
  const [search, set] = useState(''),
    [q, debounce] = useState(''),
    [filter, filterBy] = useState('all'),
    [archived, archive] = useState(false);
  useEffect(() => {
    const h = setTimeout(() => debounce(search.trim()), 230);
    return () => clearTimeout(h);
  }, [search]);
  const list = useQuery({
    queryKey: [...chatKeys.list, q],
    queryFn: ({signal}) => api<ChatMeta[]>('/chats?q=' + encodeURIComponent(q), {signal}),
  });
  const patch = async (c: ChatMeta, b: object) => {
    try {
      await api('/chats/' + c.id, {method: 'PATCH', body: b});
      await qc.invalidateQueries({queryKey: chatKeys.list});
    } catch (err) {
      report(err);
    }
  };
  const visible =
    list.data?.filter(c => (!slug || c.slug === slug) && !!c.archived === archived && (filter === 'all' || c.engine === filter)) ?? [];
  const projects = [...new Set(visible.map(c => c.slug))];
  return (
    <Dialog open onOpenChange={onClose} title="Lịch sử trò chuyện">
      <div className={s.filters}>
        <label>
          <Search size={16} />
          <input autoFocus type="search" value={search} placeholder="Tìm tiêu đề hoặc nội dung" onChange={e => set(e.target.value)} />
        </label>
        <Select
          size="sm"
          aria-label="Lọc trợ lý"
          value={filter}
          onChange={filterBy}
          options={[
            {value: 'all', label: 'Tất cả'},
            {value: 'claude', label: 'Claude'},
            {value: 'codex', label: 'Codex'},
          ]}
        />
        <IconButton
          label={archived ? 'Xem phiên hiện tại' : 'Xem kho lưu trữ'}
          icon={archived ? <ArchiveRestore size={17} /> : <Archive size={17} />}
          onClick={() => archive(!archived)}
        />
      </div>
      {archived && <p>Kho lưu trữ</p>}
      {list.isLoading ? 'Đang tải…' : list.isError ? 'Không tải được lịch sử.' : !visible.length && <p>Không có phiên phù hợp.</p>}
      {projects.map(p => (
        <div key={p ?? ''} className={s.group}>
          <strong>{p ?? 'Ngoài dự án'}</strong>
          {visible
            .filter(c => c.slug === p)
            .map(c => (
              <div key={c.id} className={s.history}>
                <button disabled={archived} onClick={() => pick(c.id)}>
                  <span>{c.title}</span>
                  <small>
                    {engineName(c.engine)} · {runs.some(r => r.id === c.id) ? 'Đang chạy' : new Date(c.updatedAt).toLocaleString('vi-VN')}
                  </small>
                </button>
                <IconButton
                  size="sm"
                  label="Đổi tên"
                  icon={<Pencil size={14} />}
                  onClick={() => {
                    const t = prompt('Tên phiên', c.title);
                    if (t?.trim()) void patch(c, {title: t});
                  }}
                />
                <IconButton
                  size="sm"
                  label={c.pinned ? 'Bỏ ghim' : 'Ghim'}
                  icon={c.pinned ? <PinOff size={14} /> : <Pin size={14} />}
                  onClick={() => void patch(c, {pinned: !c.pinned})}
                />
                <IconButton size="sm" label="Tạo nhánh" icon={<GitFork size={14} />} onClick={() => fork(c.id, c.engine)} />
                <IconButton
                  size="sm"
                  disabled={runs.some(r => r.id === c.id) || !!c.queue?.length}
                  label={archived ? 'Khôi phục' : 'Lưu trữ'}
                  icon={archived ? <ArchiveRestore size={14} /> : <Archive size={14} />}
                  onClick={() => void patch(c, {archived: !archived})}
                />
              </div>
            ))}
        </div>
      ))}
    </Dialog>
  );
}

export function Queue({id, items, running, variantNames}: {
  id: string; items: QueuedMessage[]; running: boolean; variantNames?: Record<string, string>;
}) {
  const [edit, set] = useState(''),
    [text, write] = useState(''),
    [saving, save] = useState(false);
  const qc = useQueryClient();
  async function act(key: string, action: string) {
    if (saving) return;
    save(true);
    try {
      await api('/chats/' + id + '/queue', {body: {id: key, action, text}});
      set('');
      await qc.invalidateQueries({queryKey: chatKeys.list});
    } catch (err) {
      report(err);
    } finally {
      save(false);
    }
  }
  return (
    <div className={s.queue}>
      {items.map((m, i) => {
        const target = m.overview ? 'Tổng quan' : m.slug && variantNames?.[m.slug];
        const label = (target ? target + ' · ' : '') + (m.text || m.images.length + ' tệp');
        return <div key={m.id}>
          {edit === m.id ? (
            <>
              <input value={text} aria-label="Tin đang chờ" onChange={e => write(e.target.value)} autoFocus />
              <IconButton size="sm" label="Lưu" icon={<Check size={15} />} onClick={() => void act(m.id, 'edit')} />
              <IconButton size="sm" label="Hủy sửa" icon={<X size={15} />} onClick={() => set('')} />
            </>
          ) : (
            <>
              <span title={label}>
                {i + 1}. {label}
                {m.access === 'full' ? ' · Toàn quyền' : m.access === 'research' ? ' · Đọc nguồn' : ''}
              </span>
              {!running && <IconButton size="sm" label="Chạy hàng chờ" icon={<Play size={14} />} onClick={() => void act(m.id, 'run')} />}
              {i > 0 && <IconButton size="sm" label="Đưa lên" icon={<ArrowUp size={14} />} onClick={() => void act(m.id, 'up')} />}
              {i < items.length - 1 && (
                <IconButton size="sm" label="Đưa xuống" icon={<ArrowDown size={14} />} onClick={() => void act(m.id, 'down')} />
              )}
              <IconButton
                size="sm"
                label="Sửa tin chờ"
                icon={<Pencil size={14} />}
                onClick={() => {
                  set(m.id);
                  write(m.text);
                }}
              />
              <IconButton size="sm" label="Bỏ tin chờ" icon={<X size={14} />} onClick={() => void act(m.id, 'delete')} />
            </>
          )}
        </div>;
      })}
    </div>
  );
}

export function Compare({versions, close}: {versions: VersionInfo[]; close: () => void}) {
  const [pair, set] = useState([versions[0]?.name, versions[1]?.name]);
  return (
    <Dialog size="lg" open onOpenChange={close} title="So sánh bản render">
      {versions.length < 2 ? (
        <p>Cần hai bản render trên máy để so sánh.</p>
      ) : (
        <div className={s.compare}>
          {pair.map((name, i) => (
            <div key={i}>
              <Select
                size="sm"
                value={name}
                aria-label={'Bản ' + (i + 1)}
                onChange={n => set(pair.map((v, k) => (i === k ? n : v)))}
                options={versions.map(v => ({value: v.name, label: v.name, disabled: v.name === pair[1 - i]}))}
              />
              <video controls muted={i === 1} playsInline src={'/' + versions.find(v => v.name === name)?.file} />
            </div>
          ))}
          <Button
            onClick={e => {
              for (const v of e.currentTarget.parentElement!.querySelectorAll('video')) {
                v.currentTime = 0;
                void v.play().catch(report);
              }
            }}
          >
            Phát cùng lúc
          </Button>
        </div>
      )}
    </Dialog>
  );
}

function sheetLabel(name: string) {
  const sheet = /^reel-(changed|review)-(\d+)\.jpg$/.exec(name);
  if (!sheet) return name;
  return (sheet[1] === 'changed' ? 'Cảnh đã thay đổi' : 'Toàn bộ cảnh') + ' · Trang ' + Number(sheet[2]);
}

export function Results({slug, close}: {slug: string; close: () => void}) {
  const q = useQuery({
    queryKey: ['chat-results', slug],
    queryFn: ({signal}) =>
      api<{frames: string[]; audit: Record<string, unknown[]> | null}>('/projects/' + slug + '/chat-results', {signal}),
    staleTime: 0,
  });
  const audit = q.data?.audit;
  const frames = q.data?.frames ?? [];
  const sheets = frames.filter(name => /^reel-(changed|review)-\d+\.jpg$/.test(name)).sort();
  const other = frames.filter(name => !sheets.includes(name));
  return (
    <Dialog open size="lg" onOpenChange={close} title="Khung hình và kiểm tra video">
      {q.isLoading ? (
        'Đang tải…'
      ) : q.isError ? (
        'Không tải được kết quả.'
      ) : (
        <>
          {audit ? (
            <>
              <b>Báo cáo gần nhất</b>
              {(['errors', 'warnings', 'waived'] as const).map((field, i) => {
                const rows = Array.isArray(audit[field]) ? audit[field] : [];
                return (
                  <details className={s.audit} key={field} open={!!rows.length && i === 0}>
                    <summary>
                      {['Lỗi', 'Cảnh báo', 'Ngoại lệ'][i]} · {rows.length}
                    </summary>
                    {rows.map((r, j) => (
                      <pre key={j}>{JSON.stringify(r, null, 2)}</pre>
                    ))}
                  </details>
                );
              })}
            </>
          ) : (
            <p>Chưa có báo cáo. Gõ /audit để yêu cầu kiểm tra.</p>
          )}
          <div className={s.frames}>
            {[...sheets, ...other].map(name => {
              const src = '/projects/' + slug + '/preview/' + encodeURIComponent(name) + '?v=' + q.dataUpdatedAt;
              return (
                <a key={name} href={src} target="_blank" rel="noreferrer">
                  <img src={src} alt="" loading="lazy" />
                  {sheetLabel(name)}
                </a>
              );
            })}
          </div>
          {!q.data?.frames.length && <p>Chưa có khung hình xem trước.</p>}
        </>
      )}
    </Dialog>
  );
}
