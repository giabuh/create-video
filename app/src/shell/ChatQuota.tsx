import {useEffect, useRef, useState} from 'react';
import {useQuery} from '@tanstack/react-query';
import {RefreshCw} from 'lucide-react';
import type {ChatAccount, ChatQuota as Snapshot, QuotaWindow} from '../../shared/types.ts';
import {api} from '../api/client.ts';
import s from './ChatQuota.module.css';

const time = new Intl.DateTimeFormat('vi-VN', {hour: '2-digit', minute: '2-digit', hourCycle: 'h23'});
const date = new Intl.DateTimeFormat('vi-VN', {day: '2-digit', month: '2-digit'});
function WindowInfo({
  label,
  value,
  now,
  loading,
  stale,
}: {
  label: string;
  value?: QuotaWindow | null;
  now: number;
  loading: boolean;
  stale: boolean;
}) {
  const reset = value?.resetsAt ? new Date(value.resetsAt * 1000) : null;
  const expired = reset && reset.getTime() <= now;
  const remaining = value?.used == null || expired ? null : Math.max(0, 100 - value.used);
  const percent = remaining === null ? '—' : remaining > 0 && remaining < 1 ? '<1%' : Math.round(remaining) + '%';
  const today = reset && reset.toDateString() === new Date(now).toDateString();
  const when = reset && !expired ? time.format(reset) + (today ? '' : ' ' + date.format(reset)) : null;
  const fallback = loading ? 'Đang tải…' : expired ? 'Chờ cập nhật' : 'Chưa có dữ liệu';
  return (
    <div className={s.window} data-low={(remaining != null && remaining <= 10) || undefined}>
      <div>
        <b>{label}</b> còn <strong>{percent}</strong>
        {stale && value && <span> · cũ</span>}
      </div>
      <small>
        {when ? (
          <>
            Đặt lại <time dateTime={reset!.toISOString()}>{when}</time>
          </>
        ) : (
          fallback
        )}
      </small>
    </div>
  );
}

export function ChatQuota({account, active}: {account: ChatAccount; active: boolean}) {
  const [now, setNow] = useState(Date.now);
  const path = '/chat/accounts/' + encodeURIComponent(account.name) + '/quota';
  const force = useRef(false);
  const q = useQuery({
    queryKey: ['chat-quota', account.name],
    queryFn: ({signal}) => {
      const url = path + (force.current ? '?refresh=1' : '');
      force.current = false;
      return api<Snapshot>(url, {signal});
    },
    enabled: active,
    staleTime: 60_000,
    refetchInterval: 180_000,
    retry: false,
  });
  const data = q.data;
  const busy = q.isFetching;
  const stale = q.isError || !!data?.stale;
  const refresh = () => {
    if (busy) return;
    force.current = true;
    void q.refetch();
  };
  useEffect(() => {
    if (!active) return;
    setNow(Date.now());
    const tick = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(tick);
  }, [active, data?.fetchedAt]);
  const next = Math.min(...[data?.fiveHour, data?.week].map((v) => (v?.resetsAt ? v.resetsAt * 1000 : Infinity)));
  useEffect(() => {
    const delay = next - Date.now();
    if (!active || !Number.isFinite(delay) || delay <= 0) return;
    const handle = setTimeout(() => {
      setNow(Date.now());
      void q.refetch();
    }, delay + 1200);
    return () => clearTimeout(handle);
  }, [active, next, q.refetch]);
  const fallback = (type: string) =>
    account.limit?.type === type
      ? {used: account.limit.utilization == null ? null : account.limit.utilization * 100, resetsAt: account.limit.resetsAt}
      : null;
  const title = 'Làm mới hạn mức ' + account.name + (data?.fetchedAt ? ' · Cập nhật lúc ' + time.format(data.fetchedAt) : '');
  return (
    <section aria-label={'Hạn mức còn lại của ' + account.name} className={s.quota} aria-busy={busy}>
      <WindowInfo label="5h" value={data?.fiveHour ?? fallback('five_hour')} now={now} stale={stale} loading={busy} />
      <WindowInfo label="1w" value={data?.week ?? fallback('seven_day')} now={now} stale={stale} loading={busy} />
      <button type="button" aria-label="Làm mới hạn mức" title={title} onClick={() => void refresh()} disabled={busy}>
        <RefreshCw size={14} aria-hidden />
      </button>
    </section>
  );
}
