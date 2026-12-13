import {useState} from 'react';
import {useQuery} from '@tanstack/react-query';
import {ChevronRight, Network} from 'lucide-react';
import type {AgentActivity, AgentLog, ChatEvent, Engine} from '../../shared/types.ts';
import {api} from '../api/client.ts';
import s from './ChatTimeline.module.css';

type Tool = Extract<ChatEvent, {kind: 'tool'}>;
export const isAgent = (tool: Tool) => !!tool.agent || tool.name === 'Agent' || tool.name === 'Task';
const labels: Record<AgentActivity['state'], string> = {
  starting: 'Đang khởi chạy',
  running: 'Đang làm',
  stopped: 'Đã dừng',
  done: 'Đã xong',
  error: 'Gặp lỗi',
  unknown: 'Chưa rõ kết quả',
};
const actions = {sent: 'Đã gọi', done: 'Đã xong', error: 'Lỗi'};

export function AgentCard({chatId, tool, active, engine}: {chatId: string; tool: Tool; active: boolean; engine: Engine}) {
  const [open, setOpen] = useState(false);
  const legacyBackground = !tool.agent && /async agent launched|agent launched in the background/i.test(tool.output ?? '');
  const pending =
    tool.agent?.state ?? (tool.status === 'error' ? 'error' : legacyBackground || tool.status === 'running' ? 'running' : 'done');
  const canLoad = engine === 'claude' && !!tool.id;
  const history = useQuery({
    queryKey: ['subagent', chatId, tool.id],
    queryFn: ({signal}) =>
      api<AgentLog | null>('/chats/' + encodeURIComponent(chatId) + '/agents/' + encodeURIComponent(tool.id!), {signal}),
    enabled: canLoad && open,
    refetchInterval: open && active && (pending === 'starting' || pending === 'running') ? 4000 : false,
    retry: false,
  });
  const log = history.data;
  const state = log?.outcome ?? (!active && (pending === 'running' || pending === 'starting') ? 'unknown' : pending);
  const name = tool.summary || tool.agent?.role || (engine === 'codex' ? 'Codex' : 'Claude');
  const info = [tool.agent?.role ?? log?.role, tool.agent?.model ?? log?.model].filter((x) => x && x !== name).join(' · ');
  const result = legacyBackground ? undefined : tool.output?.split(/\nagentId:/i)[0];
  return (
    <details className={s.agent} data-state={state} onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>
        <Network size={16} aria-hidden />
        <span>Trợ lý con</span>
        <strong>{labels[state]}</strong>
        <ChevronRight size={14} aria-hidden />
        <b>{name}</b>
      </summary>
      {open && (
        <div>
          {info && <p>{info}</p>}
          {tool.agent?.action && <p>{tool.agent.action}</p>}
          {log?.actions.length ? (
            <ol aria-label="Thao tác gần đây">
              {log.actions.map((action, i) => (
                <li key={i}>
                  <span>{action.name}</span>
                  <small>{actions[action.state]}</small>
                </li>
              ))}
            </ol>
          ) : null}
          {result && <p>{result}</p>}
          {canLoad && history.isLoading && <p>Đang đọc nhật ký…</p>}
          {history.isError && (
            <button type="button" onClick={() => void history.refetch()}>
              Tải lại nhật ký
            </button>
          )}
          {state === 'unknown' ? (
            <p>Chưa có xác nhận hoàn thành từ trợ lý con.</p>
          ) : (
            !result &&
            !tool.agent?.action &&
            !log?.actions.length &&
            !history.isLoading && <p>Chưa có thêm chi tiết từ {engine === 'codex' ? 'Codex' : 'Claude'}.</p>
          )}
        </div>
      )}
    </details>
  );
}
