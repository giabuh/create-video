import {Fragment, memo, useId, useMemo, useState} from 'react';
import {
  CheckCircle2,
  ChevronRight,
  Circle,
  CircleAlert,
  CircleDot,
  Clock3,
  Copy,
  FilePenLine,
  FileText,
  GitFork,
  Info,
  Search,
  Terminal,
  Wrench,
} from 'lucide-react';
import type {ChatAnswer, ChatEvent, Engine} from '../../shared/types.ts';
import {IconButton, toast} from '../ui/index.ts';
import {ChatTimelinePrompt} from './ChatTimelinePrompt.tsx';
import {limitText} from './chatView.ts';
import {copyText} from './clipboard.ts';
import {mdToHtml} from './markdown.ts';
import s from './ChatTimeline.module.css';

type Props = {
  chatId: string;
  engine: Engine;
  events: ChatEvent[];
  running: boolean;
  verbose: boolean;
  draft: string;
  output: Record<string, string>;
  onAnswer: (id: string, answer: ChatAnswer) => Promise<void>;
  onFork: (index: number) => void;
  media: (name: string) => React.ReactNode;
  checkpoint: (id: string, files: string[]) => React.ReactNode;
};

function duration(ms: number) {
  if (ms < 1000) return `${ms} ms`;
  const seconds = Math.round(ms / 1000);
  if (seconds < 60) return `${seconds} giây`;
  return `${Math.floor(seconds / 60)} phút${seconds % 60 ? ` ${seconds % 60} giây` : ''}`;
}

const Timestamp = memo(function Timestamp({at}: {at: number}) {
  const date = new Date(at);
  if (!Number.isFinite(at) || !Number.isFinite(date.getTime())) return null;
  return (
    <time dateTime={date.toISOString()} title={date.toLocaleString('vi-VN')}>
      {date.toLocaleTimeString('vi-VN', {hour: '2-digit', minute: '2-digit'})}
    </time>
  );
});

const Markdown = memo(function Markdown({text}: {text: string}) {
  return <div className={s.md} data-body dangerouslySetInnerHTML={{__html: mdToHtml(text)}} />;
});

async function copyMessage(button: HTMLElement) {
  const body = button.closest('[data-msg]')?.querySelector<HTMLElement>('[data-body]');
  if (!body) return;
  try {
    await copyText(body.innerText ?? body.textContent ?? '');
    toast({title: 'Đã sao chép'});
  } catch {
    toast({title: 'Không sao chép được', tone: 'error'});
  }
}

const Actions = memo(function Actions({index, onFork}: {index: number; onFork: Props['onFork']}) {
  return (
    <>
      <IconButton size="sm" label="Sao chép" icon={<Copy size={14} />} onClick={e => void copyMessage(e.currentTarget)} />
      <IconButton size="sm" label="Tách nhánh từ đây" icon={<GitFork size={14} />} onClick={() => onFork(index)} />
    </>
  );
});

type Tool = Extract<ChatEvent, {kind: 'tool'}>;

type Row = {batch?: Tool[]; event: ChatEvent; index: number; answer?: ChatAnswer};

// Updates keep the original row and event index. Providers can reuse IDs on the next turn.
function transcript(events: ChatEvent[]) {
  const rows: Row[] = [];
  const requests = new Map<string, Row>();
  const tools = new Map<string, Row>();
  let plan: Row | undefined;
  let start = 0;
  for (const [index, event] of events.entries()) {
    if ((event.kind === 'user' && !event.followup) || event.kind === 'done' || event.kind === 'error') {
      requests.clear();
      tools.clear();
      plan = undefined;
      start = index;
    }
    const row = {event, index};
    if (event.kind === 'request') requests.set(event.id, row);
    if (event.kind === 'resolved') {
      const request = requests.get(event.id);
      if (request) request.answer = event.answer;
      continue;
    }
    if (event.kind === 'plan') {
      if (plan) {
        plan.event = event;
        continue;
      }
      plan = row;
    }
    if (event.kind === 'tool' && event.id) {
      const prior = tools.get(event.id);
      if (prior?.event.kind === 'tool') {
        prior.event = {...prior.event, ...event};
        continue;
      }
      tools.set(event.id, row);
    }
    if (event.kind === 'output') {
      const prior = tools.get(event.id);
      if (prior?.event.kind === 'tool') {
        prior.event = {...prior.event, output: (prior.event.output ?? '') + event.text};
      }
      continue;
    }
    rows.push(row);
  }
  const last = events.findLast(e => !['checkpoint', 'usage', 'notice'].includes(e.kind));
  const interrupted = last && last.kind !== 'done' && last.kind !== 'error';
  const compact: Row[] = [];
  for (const row of rows) {
    const e = row.event;
    if (e.kind === 'usage') continue;
    if (e.kind !== 'tool' || e.status === 'running' || e.status === 'error') {
      compact.push(row);
      continue;
    }
    const prev = compact.at(-1);
    if (prev?.batch) prev.batch.push(e);
    else compact.push({...row, batch: [e]});
  }
  return {rows, compact, start, interrupted};
}

function Plan({steps, active}: {steps: Extract<ChatEvent, {kind: 'plan'}>['steps']; active: boolean}) {
  if (!steps.length) return null;
  return (
    <section className={s.plan}>
      <strong>Kế hoạch</strong>
      <ol>
        {steps.map(({status, text}, i) => {
          const Icon = status === 'done' ? CheckCircle2 : status === 'running' ? CircleDot : Circle;
          const label = status === 'done' ? 'Đã xong' : status === 'pending' ? 'Chưa bắt đầu' : active ? 'Đang làm' : 'Chưa xong';
          return (
            <li key={i} data-status={status === 'running' && !active ? 'pending' : status}>
              <Icon size={14} aria-label={label} role="img" />
              <span>{text}</span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

const toolIcons: Record<string, typeof Terminal> = {Bash: Terminal, Read: FileText, Edit: FilePenLine, Write: FilePenLine, Search};

function Activity({tool, live, active, verbose}: {tool: Tool; live?: string; active: boolean; verbose: boolean}) {
  const [open, setOpen] = useState(verbose);
  const id = useId();
  const label = tool.name === 'Skill' ? tool.summary : [tool.name, tool.summary].filter(Boolean).join(': ');
  const failed = tool.status === 'error';
  const running = tool.status === 'running' && active;
  const result = failed || tool.status === 'done' ? (tool.output ?? live) : (live ?? tool.output);
  const Icon = failed ? CircleAlert : Object.hasOwn(toolIcons, tool.name) ? toolIcons[tool.name] : Wrench;
  return (
    <div className={s.activity} data-status={failed ? 'error' : running ? 'running' : undefined}>
      <button type="button" className={s.summary} aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
        <Icon size={15} aria-hidden />
        <span className={s.label} title={label}>
          {label}
        </span>
        {running && <span>Đang chạy</span>}
        {failed && <span>Lỗi</span>}
        {tool.status === 'running' && !active && <span>Đã ngắt</span>}
        {tool.status === 'done' && <span className="sr-only">Đã xong</span>}
        {tool.durationMs != null && <span>{duration(tool.durationMs)}</span>}
        <ChevronRight size={14} aria-hidden className={s.chevron} />
      </button>
      <div id={id} hidden={!open} className={s.details}>
        {open && (
          <>
            {tool.detail && tool.detail !== tool.summary && <pre>{tool.detail}</pre>}
            {result && <pre>{result}</pre>}
            {!tool.detail && !result && <span>{running ? 'Đang chờ kết quả…' : 'Không có thêm chi tiết.'}</span>}
          </>
        )}
      </div>
    </div>
  );
}

export function ChatTimeline({chatId, events, engine, running, verbose, output, draft, onAnswer, onFork, media, checkpoint}: Props) {
  const {rows, compact, start, interrupted} = useMemo(() => transcript(events), [events]);
  return (
    <div key={chatId} className={s.timeline}>
      {(verbose ? rows : compact).map(({event: e, index: i, answer, batch}) => {
        if (batch && batch.length > 1)
          return (
            <details key={i} className={s.batch}>
              <summary>
                <Terminal size={15} />
                {batch.length} thao tác ·{' '}
                {Array.from(new Set(batch.map(t => t.name)))
                  .slice(0, 3)
                  .join(', ')}
                <ChevronRight size={14} />
              </summary>
              {batch.map((tool, j) => (
                <Activity key={j} tool={tool} active={false} verbose={false} />
              ))}
            </details>
          );
        const active = running && i >= start;
        switch (e.kind) {
          case 'user': {
            return (
              <div key={i} className={s.mine} data-msg>
                <div className={s.bubble}>
                  {!!e.images?.length && (
                    <div className={s.images}>
                      {e.images.map((name, k) => (
                        <Fragment key={k}>{media(name)}</Fragment>
                      ))}
                    </div>
                  )}
                  <span data-body>{e.text}</span>
                </div>
                <div className={s.meta}>
                  {e.followup && <span>Tin bổ sung</span>}
                  <span>{e.account}</span>
                  <Timestamp at={e.at} />
                  <Actions index={i} onFork={onFork} />
                </div>
              </div>
            );
          }
          case 'text':
            return (
              <div key={i} data-msg>
                <Markdown text={e.text} />
                <div className={s.meta}>
                  <Actions index={i} onFork={onFork} />
                </div>
              </div>
            );
          case 'request':
            return <ChatTimelinePrompt key={`${i}-${e.id}`} request={e} active={active} answer={answer} onAnswer={onAnswer} />;
          case 'plan':
            return <Plan key={i} steps={e.steps} active={active} />;
          case 'notice':
            return (
              <div key={i} className={s.notice}>
                <Info size={14} aria-hidden />
                {e.text}
              </div>
            );
          case 'error':
            return (
              <div key={i} role="alert" className={s.error}>
                <CircleAlert size={16} aria-hidden />
                <div>
                  {e.limit ? (
                    <>
                      {limitText(e.limit)}
                      <small>Chọn tài khoản khác rồi gửi tiếp nếu muốn.</small>
                    </>
                  ) : (
                    e.message
                  )}
                </div>
              </div>
            );
          case 'tool':
            return (
              <Activity
                key={`${i}-${verbose}`}
                tool={e}
                active={active}
                verbose={verbose}
                live={active && e.id && Object.hasOwn(output, e.id) ? output[e.id] : undefined}
              />
            );
          case 'checkpoint':
            return <Fragment key={i}>{checkpoint(e.id, e.files)}</Fragment>;
          case 'done':
            return e.durationMs == null ? null : (
              <div key={i} className={s.meta}>
                <Clock3 size={13} aria-hidden />
                {engine === 'codex' ? 'Codex' : 'Claude'} · {duration(e.durationMs)}
              </div>
            );
          default:
            return null;
        }
      })}
      {!running && interrupted && (
        <div className={s.notice}>
          <CircleAlert size={14} aria-hidden />
          Lượt này bị ngắt.
        </div>
      )}
      {running && draft && <Markdown text={draft} />}
    </div>
  );
}
