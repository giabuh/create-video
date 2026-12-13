import {useState} from 'react';
import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query';
import type {HistoryUsage} from '../../../shared/history.ts';
import {qk} from '../../api/hooks.ts';
import {api} from '../../api/client.ts';
import {Button, ConfirmDialog, ErrorState, Spinner, fmtBytes, toast} from '../../ui/index.ts';
import s from './Settings.module.css';

export function HistorySettings() {
  const qc = useQueryClient();
  const [choice, setChoice] = useState<{slug: string; keep: number}>();
  const queryKey = qk.historyUsage;
  const usage = useQuery({queryKey, queryFn: ({signal}) => api<HistoryUsage[]>('/history/usage', {signal})});
  const compact = useMutation({
    mutationFn: ({slug, keep}: {slug: string; keep: number}) =>
      api('/projects/' + encodeURIComponent(slug) + '/history/compact', {body: {keep}}),
    onSuccess: (_, {slug}) => {
      setChoice(undefined);
      void qc.invalidateQueries({queryKey: qk.history(slug)});
      return qc.invalidateQueries({queryKey});
    },
    onError: error => { setChoice(undefined); toast({title: 'Chưa dọn được lịch sử', description: error.message, tone: 'error'}); },
  });
  return <section className={s.card}>
    <h2>Lịch sử thay đổi</h2>
    <div className={s.muted}>Mỗi dự án giữ tối đa 50 lần hoàn tác trong bộ nhớ và 100 mốc thường trên đĩa.
      Mốc đã ghim và đã duyệt được giữ riêng. Dung lượng dùng chung được tính một lần vào nhóm đã bảo vệ.</div>
    {usage.isPending ? <Spinner label="Đang tính dung lượng" /> : usage.error
      ? <ErrorState error={usage.error} onRetry={() => void usage.refetch()} />
      : !usage.data.length ? <div className={s.muted}>Chưa có lịch sử trên đĩa.</div>
      : usage.data.map(row => <div className={s.head} key={row.slug}>
        <div style={{flex: '1 1 300px', overflowWrap: 'anywhere'}}>
          <strong>{row.slug} · {fmtBytes(row.ordinaryBytes + row.protectedBytes + row.indexBytes)}</strong>
          <div className={s.muted}>{row.ordinary} mốc thường · {fmtBytes(row.ordinaryBytes)}　{row.protected} mốc đã bảo vệ · {fmtBytes(row.protectedBytes)}</div>
          <div className={s.muted}>Danh mục · {fmtBytes(row.indexBytes)}</div>
        </div>
        {[50, 10].map(keep => row.ordinary > keep && <Button key={keep} size="sm"
          onClick={() => setChoice({slug: row.slug, keep})}>Giữ {keep} mốc gần nhất</Button>)}
      </div>)}
    <ConfirmDialog open={!!choice} title="Dọn lịch sử thay đổi?" danger confirmLabel="Dọn lịch sử"
      description={`Chỉ giữ ${choice?.keep} mốc thường gần nhất của ${choice?.slug}. Các mốc đã duyệt và đã ghim vẫn được giữ. Không thể hoàn tác việc dọn lịch sử.`}
      onOpenChange={open => { if (!open) setChoice(undefined); }} loading={compact.isPending}
      onConfirm={() => choice && compact.mutate(choice)} />
  </section>;
}
