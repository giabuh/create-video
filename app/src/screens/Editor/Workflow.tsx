import {useRef, useState} from 'react';
import {useQuery} from '@tanstack/react-query';
import {Link} from 'react-router';
import {ArrowUpRight, Check, ChevronDown, Circle, CircleCheck, Clock3, ListChecks, TriangleAlert} from 'lucide-react';
import type {VideoWorkflow, WorkflowStage, WorkflowTask} from '../../../shared/types.ts';
import {api} from '../../api/client.ts';
import {qk} from '../../api/hooks.ts';
import {isLive, useJobs} from '../../api/events.ts';
import {useScript} from '../../api/script.ts';
import {useEditor} from './EditorContext.tsx';
import type {Pane} from './scriptView.ts';
import s from './Workflow.module.css';

type Jump = (pane: Pane, id?: string) => void;
type Detail = 'tasks' | 'issues';
const icons = {pending: Circle, done: CircleCheck, doing: Clock3, blocked: TriangleAlert};

function Fold({open, children}: {open: boolean; children: React.ReactNode}) {
  return <div className={s.fold} data-open={open} inert={!open}><div>{children}</div></div>;
}

export function Workflow({jump}: {jump: Jump}) {
  const {slug, storyboard} = useEditor();
  const script = useScript(slug).data?.script;
  const {data, isError, refetch} = useQuery({
    queryKey: qk.workflow(slug),
    queryFn: ({signal}) => api<VideoWorkflow>(`/projects/${encodeURIComponent(slug)}/workflow`, {signal}),
  });
  const job = useJobs().find(j => j.project === slug && isLive(j) && (j.kind === 'render' || j.kind === 'voice'));
  const [open, setOpen] = useState(false);
  const [inspect, setInspect] = useState<number | null>(null);
  const [detail, setDetail] = useState<{stage: number; kind: Detail} | null>(null);
  const header = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  if (isError) return <div className={s.root}><button onClick={() => void refetch()}>Chưa tải được quy trình · Thử lại</button></div>;
  if (!data) return null;
  const {stages} = data;
  const current = job ? (job.kind === 'voice' ? 3 : 6) : data.current;
  const selected = open && inspect !== null ? inspect : current;
  const toggle = () => {
    setOpen(!open);
    setInspect(null);
    if (list.current) list.current.scrollTop = 0;
    if (open) header.current?.focus({preventScroll: true});
  };
  const links = ({beat, scene}: Pick<WorkflowTask, 'beat' | 'scene'>) => {
    const line = script?.beats?.findIndex(b => b.id === beat) ?? -1;
    const shot = storyboard.scenes.findIndex(sc => sc.id === scene);
    return <>
      {line >= 0 && <button onClick={() => jump('script', beat)}>Câu {line + 1}<ArrowUpRight size={14} /></button>}
      {shot >= 0 && <button onClick={() => jump('video', scene)}>Cảnh {shot + 1}<ArrowUpRight size={14} /></button>}
    </>;
  };
  const row = (step: WorkflowStage, n: number) => {
    const active = n === current;
    const done = n < current && step.completed;
    const status = active && job ? (job.state === 'queued' ? 'Đang chờ' : 'Đang thực hiện') : step.status;
    const shown = n === selected;
    const kind = shown && detail?.stage === n ? detail.kind : null;
    const flip = (k: Detail) => setDetail(kind === k ? null : {stage: n, kind: k});
    const errors = step.issues.filter(f => f.level === 'errors').length;
    const warnings = step.issues.length - errors;
    const label = [errors && errors + ' lỗi', warnings && warnings + ' cảnh báo'].filter(Boolean).join(' · ');
    return <div key={n} className={s.row} data-active={active} data-done={done} data-last={n === stages.length}>
      <button ref={active ? header : undefined} type="button" className={s.heading}
        aria-current={active ? 'step' : undefined} aria-expanded={active ? open : shown}
        title={active ? (open ? 'Thu gọn quy trình' : 'Mở toàn bộ quy trình') : undefined}
        onClick={active ? toggle : () => setInspect(shown ? null : n)}>
        <span className={s.num}>{done ? <Check size={15} /> : n}</span>
        <strong>{step.title}</strong>
        <small>{status || (n === 5 ? 'Bạn xem trước' : '')}</small>
        {active && <ChevronDown size={16} className={s.chevron} />}
      </button>
      {shown && <div className={s.more}>
        <div aria-live={active ? 'polite' : undefined}>{active && job ? job.step || job.label : step.summary}</div>
        <div className={s.actions}>
          {step.tasks.length > 0 && <button aria-expanded={kind === 'tasks'} onClick={() => flip('tasks')}>
            <ListChecks size={16} /> {kind === 'tasks' ? 'Ẩn' : 'Xem'} {step.tasks.length} việc <ChevronDown size={14} className={s.chevron} />
          </button>}
          {label && <button aria-expanded={kind === 'issues'} onClick={() => flip('issues')} data-error={errors > 0}>
            <TriangleAlert size={15} /> {label}
          </button>}
          {n === 5 && storyboard.scenes.length > 0 && <button onClick={() => jump('video')}>Xem bản nháp <ArrowUpRight size={14} /></button>}
          {n === 6 && <Link to={`/p/${encodeURIComponent(slug)}/renders`}>Bản render <ArrowUpRight size={14} /></Link>}
        </div>
        <Fold open={kind !== null}>
          {kind === 'issues' && step.issues.map((issue, i) => <div key={i} className={s.task}>
            <b data-error={issue.level === 'errors'}>{issue.level === 'errors' ? 'Lỗi' : 'Lưu ý'}</b>
            <div>{issue.message}</div>
            <div className={s.actions}>{links(issue)}{issue.relatedBeat && links({beat: issue.relatedBeat})}</div>
          </div>)}
          {kind === 'tasks' && step.tasks.map((t, i) => {
            const Icon = icons[t.state] ?? Circle;
            return <div key={t.id ? 'task-' + t.id : i} className={s.task}>
              <b data-error={t.state === 'blocked'}><Icon size={15} data-done={t.state === 'done'} />
                {t.title} {t.by && <small>{t.by === 'codex' ? 'Codex' : 'Claude'}</small>}</b>
              {t.why && <div>{t.why}</div>}
              {t.note && <div>{t.note}</div>}{links(t)}
            </div>;
          })}
        </Fold>
      </div>}
    </div>;
  };
  return <section className={s.root} aria-label="Quy trình dựng video" data-expanded={open}
    onKeyDown={e => {if (e.key === 'Escape' && open) {e.stopPropagation(); toggle();}}}>
    <div ref={list} className={s.list}>
      <Fold open={open}>{stages.slice(0, current - 1).map((stage, i) => row(stage, i + 1))}</Fold>
      {row(stages[current - 1], current)}
      <Fold open={open}>{stages.slice(current).map((stage, i) => row(stage, current + i + 1))}</Fold>
    </div>
    <Fold open={open}><button className={s.close} onClick={toggle}><ListChecks size={17} />Quy trình dựng video<small>Thu gọn</small><ChevronDown size={15} /></button></Fold>
  </section>;
}
