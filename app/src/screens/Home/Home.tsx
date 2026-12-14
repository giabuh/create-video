import {useState} from 'react';
import {useQuery} from '@tanstack/react-query';
import {Link} from 'react-router';
import {ArrowRight, ArrowUpRight, Check, ChevronRight, Clock3, Film, Sparkles} from 'lucide-react';
import type {HomeStatus} from '../../../shared/home.ts';
import type {ScriptStatus} from '../../../shared/types.ts';
import {api} from '../../api/client.ts';
import {setChatOpen, useChatRuns} from '../../api/chat.ts';
import {qk, useProjects, useSceneTemplates} from '../../api/hooks.ts';
import {isLive, useJobs} from '../../api/events.ts';
import {Button, ErrorState, fmtRelTime, fmtTime, Skeleton, VideoThumb} from '../../ui/index.ts';
import {JobsPanel} from '../../shell/JobsPanel.tsx';
import {NewDialog} from '../Projects/Projects.tsx';
import {homeProjects} from './home.ts';
import s from './Home.module.css';

const stages: Record<ScriptStatus, string> = {
  brief: 'Ý tưởng', directions: 'Hướng kể chuyện', writing: 'Viết kịch bản', review: 'Duyệt kịch bản', approved: 'Đã duyệt kịch bản',
};

function Idea(): React.JSX.Element {
  const [idea, setIdea] = useState(() => {
    try { return sessionStorage.getItem('studio-home-idea') ?? ''; } catch { return ''; }
  });
  const [open, setOpen] = useState(false);
  const [attempt, setAttempt] = useState(0);
  function start() {
    setAttempt(n => n + 1);
    setOpen(true);
  }
  return (
    <section className={s.idea}>
      <h1>Hôm nay bạn muốn làm video gì?</h1>
      <div className={s.composer}>
        <textarea rows={3} value={idea} aria-label="Ý tưởng video" placeholder="Chủ đề, người xem và điều bạn muốn họ nhớ…"
          onKeyDown={e => { if ((e.metaKey || e.ctrlKey) && e.key === 'Enter' && !e.nativeEvent.isComposing) start(); }}
          onChange={e => {
            setIdea(e.target.value);
            try { sessionStorage.setItem('studio-home-idea', e.target.value); } catch { /* Still editable in this tab. */ }
          }} />
        <div className={s.composeRow}>
          <span className={s.hint}>Bạn có thể bổ sung ý tưởng sau.</span>
          <Button variant="primary" onClick={start}>Dự án mới <ArrowRight size={17} aria-hidden /></Button>
        </div>
      </div>
      {attempt > 0 && <NewDialog key={attempt} open={open} onOpenChange={setOpen} idea={idea.trim()} />}
    </section>
  );
}

function Activity(): React.JSX.Element {
  const runs = useChatRuns();
  const jobs = useJobs().filter(isLive);
  return (
    <section>
      <h2><Sparkles size={18} aria-hidden />Trợ lý đang làm</h2>
      {!runs.length && !jobs.length && <p className={s.quiet}>Hiện không có tác vụ nào.</p>}
      {runs.map(run => {
        const content = <><span><b>{run.slug || 'Trò chuyện chung'}</b><small>{run.account} · Bắt đầu {fmtRelTime(run.since)}</small></span><ArrowUpRight size={17} aria-hidden /></>;
        function select() {
          try { localStorage.setItem('chat-last-' + (run.projectRoot ?? run.slug ?? 'global'), JSON.stringify(run.id)); } catch { /* storage disabled */ }
        }
        return run.slug
          ? <Link key={run.id} to={`/p/${encodeURIComponent(run.slug)}${run.overview ? '?overview=1' : ''}`} className={s.task} onClick={select}>{content}</Link>
          : <button type="button" key={run.id} className={s.task} onClick={() => { select(); setChatOpen(true); }}>{content}</button>;
      })}
      {jobs.length > 0 && <JobsPanel />}
    </section>
  );
}

export function HomeScreen(): React.JSX.Element {
  const projects = useProjects();
  const statuses = useQuery({
    queryKey: qk.home, queryFn: ({signal}) => api<HomeStatus[]>('/home', {signal}),
    refetchOnMount: 'always', refetchOnWindowFocus: true, refetchInterval: 20_000,
  });
  const all = homeProjects(projects.data ?? [], statuses.data ?? []);
  const pending = all.filter(p => p.pending.length);
  // quiet and optional: no line while the library is loading, unreadable or has nothing waiting
  const newScenes = useSceneTemplates().data?.templates.filter(t => t.status === 'pending').length ?? 0;
  return (
    <div className={s.home}>
      <Idea />
      <div className={s.dashboard}>
        <section className={s.recent}>
          <div className={s.heading}>
            <h2>Dự án gần đây</h2>
            <Link to="/projects">Tất cả dự án <ArrowRight size={15} aria-hidden /></Link>
          </div>
          {projects.error ? <ErrorState error={projects.error} onRetry={() => void projects.refetch()} />
            : projects.isPending ? <Skeleton height={160} /> : !all.length ? <p className={s.quiet}>Dự án đầu tiên của bạn sẽ xuất hiện ở đây.</p>
            : all.slice(0, 6).map(({project: p, status, mtime}) => (
              <Link key={p.slug} className={s.project} to={`/p/${encodeURIComponent(p.slug)}`}>
                <div className={s.thumb}>
                  {p.latest ? <VideoThumb aspect="3 / 2" src={`/${p.latest.file}`} label="Video" contain /> : <Film size={22} aria-hidden />}
                </div>
                <span className={s.name}><b>{p.slug}</b>
                  <small>{[p.status === 'approved' ? 'Đã duyệt bản render' : p.latest ? p.latest.name : status ? stages[status] : null, p.sceneCount ? `${p.sceneCount} cảnh` : null, p.totalSeconds ? fmtTime(p.totalSeconds) : null, p.size.width > p.size.height ? 'Ngang' : 'Dọc'].filter(Boolean).join(' · ')}</small>
                </span>
                <small>{fmtRelTime(mtime)}</small><ChevronRight size={17} aria-hidden />
              </Link>
            ))}
        </section>
        <div className={s.aside}>
          <section>
            <h2><Clock3 size={18} aria-hidden />Chờ bạn quyết định</h2>
            {statuses.error || projects.error ? <ErrorState title="Không tải được lựa chọn" error={statuses.error ?? projects.error}
              onRetry={() => { void statuses.refetch(); void projects.refetch(); }} />
              : statuses.isPending || projects.isPending ? <Skeleton height={68} />
              : !pending.length ? <p className={s.quiet}><Check size={16} aria-hidden />Không có lựa chọn nào đang chờ.</p>
              : pending.map(({project: p, pending: items, renderFirst}) => (
                  <Link key={p.slug} className={s.task} to={`/p/${encodeURIComponent(p.slug)}${renderFirst ? '/renders' : ''}`}>
                    <span><b>{items[0]}{items.length > 1 && ` (+${items.length - 1})`}</b><small>{p.slug}</small></span>
                    <ArrowUpRight size={17} aria-hidden />
                  </Link>
              ))}
          </section>
          <Activity />
          {newScenes > 0 && <Link className={s.scenes} to="/library?tab=scenes&status=pending">{newScenes} mẫu cảnh chờ duyệt <ArrowRight size={15} aria-hidden /></Link>}
        </div>
      </div>
    </div>
  );
}
