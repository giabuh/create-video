import {useState} from 'react';
import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query';
import {FileDiff} from 'lucide-react';
import type {Checkpoint, RestoreResult, SourceChange} from '../../shared/checkpoint.ts';
import {api} from '../api/client.ts';
import {qk} from '../api/hooks.ts';
import {Button, Dialog, Segmented, Spinner} from '../ui/index.ts';
import s from './ChangeReview.module.css';

type Props = {chatId: string; id: string; files: string[]; busy: boolean; variantNames?: Record<string, string>};
type Mode = 'text' | 'source';
type Action = 'undo' | 'rewind' | 'backup';

function words(raw: string | null) {
  const result = new Map<string, string>();
  if (!raw) return result;
  let data;
  try { data = JSON.parse(raw); } catch { return result; }
  const groups = [
    ['directions', 'Hướng', {hook: 'Mở đầu', premise: 'Ý chính'}],
    ['beats', 'Câu', {text: 'Lời thoại', onScreen: 'Chữ trên màn hình', visual: 'Hình ảnh'}],
    ['scenes', 'Cảnh', {say: 'Lời đọc', caption: 'Phụ đề'}],
  ] as const;
  for (const [key, title, labels] of groups) {
    const items = data?.[key];
    if (!Array.isArray(items)) continue;
    for (const [i, item] of items.entries()) {
      for (const [field, label] of Object.entries(labels)) {
        if (typeof item?.[field] === 'string') result.set(`${title} ${item.id ?? i + 1} · ${label}`, item[field]);
      }
    }
  }
  return result;
}

function textChanges(change: SourceChange) {
  if (!/^projects\/[^/]+\/(script|storyboard)\.json$/.test(change.path)) return [];
  const before = words(change.before), after = words(change.after);
  return [...new Set([...after.keys(), ...before.keys()])]
    .filter(key => before.get(key) !== after.get(key))
    .map(key => ({key, before: before.get(key), after: after.get(key)}));
}

// Keep exact line endings and line numbers. Bound the LCS table for long scripts.
function lineChanges(change: SourceChange) {
  const lines = (value: string | null) => value?.match(/[^\n]*\n|[^\n]+$/g) ?? [];
  const a = lines(change.before), b = lines(change.after);
  let start = 0, endA = a.length, endB = b.length;
  while (start < endA && a[start] === b[start]) start++;
  while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) { endA--; endB--; }
  const width = endB - start + 1;
  const cells = (endA - start + 1) * width;
  const lengths = new Uint32Array(cells <= 1_000_000 ? cells : 0);
  const at = (i: number, j: number) => (i - start) * width + j - start;
  if (lengths.length) {
    for (let i = endA - 1; i >= start; i--) {
      for (let j = endB - 1; j >= start; j--) {
        lengths[at(i, j)] = a[i] === b[j] ? 1 + lengths[at(i + 1, j + 1)]
          : Math.max(lengths[at(i + 1, j)], lengths[at(i, j + 1)]);
      }
    }
  }
  const rows: {add: boolean; line: number; value: string}[] = [];
  let i = start, j = start;
  while (i < endA || j < endB) {
    if (i < endA && j < endB && a[i] === b[j]) { i++; j++; continue; }
    const add = i === endA || (j < endB && lengths[at(i, j + 1)] > lengths[at(i + 1, j)]);
    const value = add ? b[j++] : a[i++];
    rows.push({add, line: add ? j : i, value: value.replace(/\n$/, '').replace(/\r$/, '␍') + (value.endsWith('\n') ? '' : '  (không xuống dòng)')});
  }
  return rows;
}

function SourceDiff({change}: {change: SourceChange}) {
  const status = change.before === null ? 'Đã thêm' : change.after === null ? 'Đã xóa' : 'Đã sửa';
  const rows = lineChanges(change);
  return <section className={s.group}>
    <h3>{status} · {change.path}</h3>
    {rows.length === 0 ? 'Tệp trống' : <pre className={s.code}>{rows.map(({add, value, line}, i) =>
      <span key={i} className={add ? s.add : s.remove}>
        <span>{line} {add ? '+' : '−'}</span><span>{value}</span>
      </span>)}</pre>}
  </section>;
}

function Comparison({changes}: {changes: SourceChange[]}) {
  const text = changes.flatMap(textChanges);
  const [mode, setMode] = useState<Mode>(text.length ? 'text' : 'source');
  return <>
    <Segmented<Mode> aria-label="Cách xem thay đổi" size="sm" value={mode} onChange={setMode}
      options={[{value: 'text', label: 'Nội dung'}, {value: 'source', label: 'Mã nguồn'}]} />
    {mode === 'source' ? changes.map(change => <SourceDiff key={change.path} change={change} />)
      : text.length === 0 ? <p>Không có thay đổi về lời thoại hay chữ hiển thị. Xem chi tiết trong Mã nguồn.</p>
      : text.map(({key, before, after}) => <section className={s.group} key={key}>
        <h3>{key}</h3>
        {before !== undefined && <div className={s.remove}><strong>Trước</strong><span>{before || '(trống)'}</span></div>}
        {after !== undefined && <div className={s.add}><strong>Sau</strong><span>{after || '(trống)'}</span></div>}
      </section>)}
  </>;
}

const confirm = {
  undo: ['Hoàn tác lượt này?', 'Chỉ các tệp đã thay đổi trong lượt này sẽ được khôi phục. Nếu có chỉnh sửa mới trong các tệp đó, thao tác sẽ dừng.'],
  rewind: ['Quay lại trước lượt này?', 'Toàn bộ mã nguồn, kịch bản và phân cảnh của dự án sẽ trở về trước lượt này. Các chỉnh sửa sau đó sẽ bị ghi đè và tệp nguồn mới sẽ bị xóa. Bản render vẫn được giữ.'],
  backup: ['Khôi phục bản dự phòng?', 'Các tệp vừa khôi phục sẽ trở về trạng thái trước thao tác vừa rồi.'],
};

export function ChangeReview(props: Props) {
  return <Review key={props.chatId + '/' + props.id} {...props} />;
}

function Review({chatId, id, files, busy, variantNames}: Props) {
  const [open, setOpen] = useState(false);
  const [action, setAction] = useState<Action | null>(null);
  // Only the opaque key lives in the browser. Source stays in the chat store.
  const storageKey = `reel:backup:${chatId}:${id}`;
  const [backupId, setBackupId] = useState(() => {
    try {
      const key = localStorage.getItem(storageKey);
      return key && /^[a-zA-Z0-9_-]{1,128}$/.test(key) ? key : null;
    } catch { return null; }
  });
  const [restored, setRestored] = useState<number | null>(null);
  const qc = useQueryClient();
  const url = (key: string) => `/chats/${encodeURIComponent(chatId)}/checkpoints/${encodeURIComponent(key)}`;
  const detail = useQuery({
    queryKey: ['checkpoint', chatId, id], enabled: open, retry: false,
    queryFn: ({signal}) => api<Checkpoint>(url(id), {signal}),
  });
  const restore = useMutation({
    mutationFn: (choice: Action) => api<RestoreResult>(choice === 'backup'
      ? url(backupId!) + '?slug=' + encodeURIComponent(detail.data!.slug) : url(id), {body: {rewind: choice === 'rewind'}}),
    onSuccess: (result) => {
      setAction(null);
      setRestored(result.files.length);
      if (!result.files.length) return;
      setBackupId(result.backupId);
      try { localStorage.setItem(storageKey, result.backupId); } catch { /* Still usable in this view. */ }
      const slug = detail.data!.slug;
      for (const queryKey of [qk.project(slug), qk.script(slug), qk.projects, ['chat', chatId]]) void qc.invalidateQueries({queryKey});
    },
  });
  const choose = (next: Action | null) => { restore.reset(); setAction(next); };
  const disabled = busy || !detail.data;
  return <>
    <Button size="sm" variant="ghost" className={s.trigger} icon={<FileDiff size={16} />} onClick={() => setOpen(true)}>
      {files.length ? `Xem thay đổi · ${files.length} tệp` : 'Xem mốc trước lượt này'}
    </Button>
    <Dialog open={open} onOpenChange={value => { if (!restore.isPending) { choose(null); setOpen(value); } }}
      title={action ? confirm[action][0] : 'Thay đổi của lượt'} size={action ? 'md' : 'lg'}
      footer={action ? <>
        <Button variant="ghost" disabled={restore.isPending} onClick={() => choose(null)}>Hủy</Button>
        <Button variant={action === 'rewind' ? 'danger' : 'primary'} disabled={disabled} loading={restore.isPending}
          onClick={() => restore.mutate(action)}>Xác nhận</Button>
      </> : <>
        <Button disabled={disabled} onClick={() => choose('rewind')}>Quay lại</Button>
        <Button disabled={disabled || !files.length} onClick={() => choose('undo')}>Hoàn tác</Button>
      </>}>
      {variantNames && detail.data && <p>Video · <strong>{variantNames[detail.data.slug] ?? detail.data.slug}</strong></p>}
      {busy && <p className={s.note}>Chờ lượt hiện tại kết thúc để khôi phục.</p>}
      {action ? <>
        <p className={s.note}>{confirm[action][1]} Hệ thống sẽ lưu bản dự phòng trước khi khôi phục.</p>
        {restore.error && <p role="alert" className={s.error}>{restore.error.message}</p>}
      </> : <>
        {(backupId || restored === 0) && <div className={s.result} role="status">
          <span>{restored === 0 ? 'Không có tệp nào cần khôi phục.'
            : restored === null ? 'Có bản dự phòng.' : `Đã khôi phục ${restored} tệp.`}</span>
          {backupId && <Button size="sm" disabled={disabled} onClick={() => choose('backup')}>Dùng bản dự phòng</Button>}
        </div>}
        {detail.isPending ? <Spinner label="Đang tải thay đổi" /> : detail.isError ? <>
          <p role="alert" className={s.error}>{detail.error.message}</p>
          <Button onClick={() => void detail.refetch()}>Thử lại</Button>
        </> : detail.data.changes.length ? <Comparison changes={detail.data.changes} /> : 'Lượt này không thay đổi tệp nguồn.'}
      </>}
    </Dialog>
  </>;
}
