import {useState} from 'react';
import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query';
import {ArrowLeft, History, Pin, PinOff, Plus} from 'lucide-react';
import type {HistoryDetail, HistoryPoint} from '../../../shared/history.ts';
import {api} from '../../api/client.ts';
import {qk} from '../../api/hooks.ts';
import {Button, Dialog, ErrorState, IconButton, Segmented, Spinner, toast} from '../../ui/index.ts';
import s from './ProjectHistory.module.css';

const actors = {creator: 'Bạn', claude: 'Claude', codex: 'Codex', assistant: 'Trợ lý'};
const stamp = (at: number) => new Date(at).toLocaleString('vi-VN', {dateStyle: 'short', timeStyle: 'medium'});
const filename = (file: string) => file.endsWith('/script.json') ? 'Kịch bản' : file.endsWith('/storyboard.json') ? 'Phân cảnh' : file.split('/').at(-1);
type Side = 'before' | 'after';

export function ProjectHistory({slug, disabled}: {slug: string; disabled?: boolean}) {
  const [open, setOpen] = useState(false);
  return <>
    <IconButton label="Lịch sử thay đổi" icon={<History size={18} />} size="sm" onClick={() => setOpen(true)} />
    {open && <HistoryDialog key={slug} slug={slug} disabled={disabled} close={() => setOpen(false)} />}
  </>;
}

function HistoryDialog({slug, disabled, close}: {slug: string; disabled?: boolean; close(): void}) {
  const [point, setPoint] = useState<HistoryPoint>();
  const [side, setSide] = useState<Side>('after');
  const [selected, setSelected] = useState<string[]>([]);
  const [protectedOnly, setProtectedOnly] = useState(false);
  const qc = useQueryClient();
  const url = '/projects/' + encodeURIComponent(slug) + '/history';
  const key = ['history', slug];
  const list = useQuery({queryKey: key, gcTime: 0, queryFn: ({signal}) => api<HistoryPoint[]>(url, {signal})});
  const detail = useQuery({
    queryKey: [...key, point?.id, side], enabled: !!point, gcTime: 0, retry: false, refetchOnWindowFocus: false,
    queryFn: ({signal}) => api<HistoryDetail>(url + '/' + point!.id + '?side=' + side, {signal}),
  });
  const save = useMutation({
    mutationFn: (p?: HistoryPoint) => p
      ? api(url + '/' + p.id + '/pin', {body: {pinned: !p.pinned}})
      : api(url, {method: 'POST'}),
    onSuccess: () => {
      void qc.invalidateQueries({queryKey: ['history-usage']});
      return qc.invalidateQueries({queryKey: key});
    },
  });
  const restore = useMutation({
    mutationFn: () => api(url + '/' + point!.id + '/restore', {body: {selected, side}}),
    onSuccess: () => {
      for (const queryKey of [key, ['history-usage'], qk.project(slug), qk.projects, qk.script(slug), qk.workflow(slug), qk.library]) {
        void qc.invalidateQueries({queryKey});
      }
      toast({title: 'Đã khôi phục', description: 'Có thể quay lại bản trước trong Lịch sử thay đổi.', tone: 'success'});
      close();
    },
  });
  const choose = (p?: HistoryPoint, value: Side = 'after') => {
    if (restore.isPending) return;
    setPoint(p); setSide(value); setSelected([]); restore.reset();
  };
  const rows = list.data?.filter(p => !protectedOnly || p.approved || p.pinned);
  const parts = detail.data?.parts ?? [];
  return <Dialog open onOpenChange={v => { if (!v && !restore.isPending) close(); }} size="lg"
    title={point ? 'So sánh với hiện tại' : 'Lịch sử thay đổi'}
    description={point ? actors[point.actor] + ' · ' + point.label + ' · ' + stamp(point.at) : 'Các mốc đã duyệt và đã ghim luôn được giữ riêng.'}
    footer={point ? <>
      <Button size="sm" variant="ghost" disabled={restore.isPending} icon={<ArrowLeft size={16} />} onClick={() => choose()}>Danh sách</Button>
      <Button size="sm" variant="primary" disabled={disabled || !selected.length || detail.isFetching}
        loading={restore.isPending} onClick={() => restore.mutate()}>Khôi phục{selected.length ? ' (' + selected.length + ')' : ''}</Button>
    </> : undefined}>
    {disabled && <p className={s.warning}>Chờ lưu xong thay đổi hiện tại để tạo mốc hoặc khôi phục.</p>}
    {!point ? <>
      <div className={s.bar}>
        <Segmented size="sm" aria-label="Lọc mốc" value={protectedOnly ? 'protected' : 'all'}
          options={[{value: 'all', label: 'Tất cả'}, {value: 'protected', label: 'Đã duyệt & ghim'}]}
          onChange={v => setProtectedOnly(v === 'protected')} />
        <Button size="sm" icon={<Plus size={16} />} disabled={disabled} loading={save.isPending && !save.variables}
          onClick={() => save.mutate(undefined)}>Ghim hiện tại</Button>
      </div>
      {save.isError && <p role="alert" className={s.error}>{save.error.message}</p>}
      {list.isPending ? <Spinner label="Đang tải lịch sử" /> : list.error ? <ErrorState error={list.error} onRetry={() => void list.refetch()} />
        : !rows?.length ? <p className={s.note}>Chưa có mốc nào.</p>
        : rows.map(p => <div key={p.id} className={s.row}>
          <button className={s.entry} onClick={() => choose(p, p === list.data?.[0] && p.files.length && !p.approved ? 'before' : 'after')}>
            <span>{p.label} {p.approved && <b>Đã duyệt</b>} {p.pinned && <b>Đã ghim</b>}</span>
            <small>{actors[p.actor]} · {stamp(p.at)} {p.files.length > 0 && ' · ' + p.files.map(filename).join(', ')}</small>
          </button>
          <IconButton size="sm" label={(p.pinned ? 'Bỏ ghim ' : 'Ghim ') + stamp(p.at)} disabled={save.isPending}
            icon={p.pinned ? <PinOff size={16} /> : <Pin size={16} />} onClick={() => save.mutate(p)} />
        </div>)}
    </> : <>
      <div className={s.bar}>
        <Segmented<Side> size="sm" aria-label="Phiên bản so sánh" value={side}
          options={[{value: 'before', label: 'Trước lượt sửa'}, {value: 'after', label: 'Sau lượt sửa'}]}
          onChange={v => choose(point, v)} />
        {parts.length > 0 && <Button size="sm" variant="ghost" disabled={restore.isPending}
          onClick={() => setSelected(selected.length === parts.length ? [] : parts.map(p => p.id))}>
          {selected.length === parts.length ? 'Bỏ chọn' : 'Chọn tất cả'}
        </Button>}
      </div>
      {detail.isPending ? <Spinner label="Đang so sánh" /> : detail.error ? <ErrorState error={detail.error} onRetry={() => void detail.refetch()} /> : <>
        {!!detail.data.missing.length && <p className={s.warning}>Thiếu tệp gốc trong mốc này · {detail.data.missing.join(', ')}</p>}
        <p className={s.note}>{parts.length
          ? 'Chọn phần muốn khôi phục. Ứng dụng sẽ lưu bản dự phòng trước khi thay đổi.'
          : 'Nội dung ở mốc này giống hiện tại.'}</p>
        {parts.map(p => <section key={p.id} className={s.part}>
          <label><input type="checkbox" checked={selected.includes(p.id)} disabled={restore.isPending}
            onChange={e => setSelected(e.target.checked ? [...selected, p.id] : selected.filter(id => id !== p.id))} />{p.label}</label>
          <div className={s.compare}>
            <div><small>Hiện tại</small><pre>{p.current ?? '(không có)'}</pre></div>
            <div><small>Ở mốc này</small><pre>{p.saved ?? '(sẽ xoá)'}</pre></div>
          </div>
        </section>)}
      </>}
      {restore.isError && <div className={s.error} role="alert">{restore.error.message}
        <Button size="sm" variant="ghost" onClick={() => { choose(point, side); void detail.refetch(); }}>Tải lại</Button>
      </div>}
    </>}
  </Dialog>;
}
