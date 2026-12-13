import {useRef, useState, useEffect} from 'react';
import {useQuery} from '@tanstack/react-query';
import {ArrowRight, Check, Clapperboard, ListChecks, MessageSquarePlus, Video} from 'lucide-react';
import {Link} from 'react-router';
import type {VideoWorkflow} from '../../../shared/types.ts';
import {api} from '../../api/client.ts';
import {qk} from '../../api/hooks.ts';
import {Button, Dialog} from '../../ui/index.ts';
import {Results} from '../../shell/ChatTools.tsx';
import {useEditor} from './EditorContext.tsx';
import {useDecisionStatus, useFeedback} from './Feedback.tsx';
import type {Pane} from './scriptView.ts';
import {Workflow} from './Workflow.tsx';
import s from './Workspace.module.css';

type Jump = (pane: Pane, id?: string) => void;
const labels = ['Ý tưởng', 'Kịch bản', 'Hình ảnh & giọng', 'Dựng', 'Kiểm tra', 'Xuất'];
export function useWorkflow(slug: string) {
  return useQuery({
    queryKey: qk.workflow(slug),
    queryFn: ({signal}) => api<VideoWorkflow>('/projects/' + encodeURIComponent(slug) + '/workflow', {signal}),
  });
}
export function StageBar({stage, navigate, jump}: {stage: number; navigate(n: number): void; jump: Jump}) {
  const {slug} = useEditor();
  const flow = useWorkflow(slug).data;
  const {count, run} = useDecisionStatus(slug);
  const tasks = flow?.stages.flatMap((step) => step.tasks) ?? [];
  const progress = tasks.length ? tasks.filter((task) => task.state === 'done').length + '/' + tasks.length : '';
  const needsReview = flow?.stages[3]?.status.includes('Cần');
  const [open, set] = useState(false);
  const bar = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const button = bar.current?.querySelector<HTMLElement>('[aria-current]');
    if (button && bar.current) {
      const el = bar.current;
      const center = () => {
        el.scrollLeft = button.offsetLeft - (el.clientWidth - button.offsetWidth) / 2;
      };
      center();
      const observer = new ResizeObserver(center);
      observer.observe(el);
      return () => observer.disconnect();
    }
  }, [stage]);
  return (
    <div className={s.bar}>
      <div ref={bar} className={s.steps} role="navigation" aria-label="Các bước sản xuất">
        {labels.map((label, i) => {
          const status = flow?.stages[i];
          return (
            <button
              type="button"
              key={label}
              aria-label={label}
              aria-current={stage === i + 1 ? 'step' : undefined}
              data-stale={(needsReview && i >= 3) || undefined}
              data-working={(run && !count && status?.tasks.some((t) => t.state === 'doing')) || undefined}
              title={status?.status || label}
              onClick={() => navigate(i + 1)}
            >
              <span>
                <b aria-hidden>{status?.completed && i + 1 !== stage ? <Check size={14} /> : i + 1}</b>
                {label}
              </span>
            </button>
          );
        })}
      </div>
      <button
        type="button"
        className={s.progressButton}
        aria-label="Tiến độ và việc đang làm"
        aria-haspopup="dialog"
        title="Tiến độ và việc đang làm"
        onClick={() => set(true)}
      >
        <ListChecks size={18} aria-hidden />
        <span>Tiến độ</span>
        {progress && <b>{progress}</b>}
      </button>
      <Dialog title="Tiến độ và việc đang làm" open={open} onOpenChange={set}>
        <Workflow
          jump={(p, id) => {
            set(false);
            jump(p, id);
          }}
        />
      </Dialog>
    </div>
  );
}

export function ReviewStage({jump, navigate}: {jump: Jump; navigate(n: number): void}) {
  const {slug, storyboard, errors, stale} = useEditor();
  const q = useWorkflow(slug);
  const review = q.data?.stages[4];
  const [more, set] = useState(false);
  const {notes, open, show, send} = useFeedback();
  const pending = notes.filter((n) => !n.sent).length;
  return (
    <div className={s.scroll}>
      <div className={s.head}>
        <h2>Kiểm tra bản nháp</h2>
        <Button size="sm" icon={<Video size={16} />} onClick={() => jump('video')}>
          Xem bản nháp
        </Button>
      </div>
      <section className={s.panel}>
        <div className={s.spread}>
          <h3>{review?.status || 'Chưa kiểm tra bản hiện tại'}</h3>
          <Button size="sm" onClick={() => set(true)}>
            Ảnh và báo cáo
          </Button>
        </div>
        <p>{review?.summary}</p>
        {stale.length > 0 && <p>Cần cập nhật giọng cho {stale.length} cảnh.</p>}
        {errors.map((e, i) => (
          <p key={i} role="alert">
            {e}
          </p>
        ))}
        {review?.issues.map((issue, i) => (
          <div className={s.note} key={i}>
            <b>{issue.level === 'errors' ? 'Lỗi' : 'Lưu ý'}</b>
            <div>{issue.message}</div>
            {issue.scene && (
              <Button size="sm" onClick={() => jump('video', issue.scene)}>
                Mở cảnh
              </Button>
            )}
          </div>
        ))}
        {review?.tasks.map((t, i) => (
          <div key={i} className={s.note}>
            <div>
              <b>{t.title}</b>
              {t.note && <p>{t.note}</p>}
            </div>
            {t.scene && (
              <Button size="sm" onClick={() => jump('video', t.scene)}>
                Mở cảnh
              </Button>
            )}
          </div>
        ))}
        <div className={s.actions}>
          <Button
            disabled={!q.data?.canProduce || !storyboard.scenes.length}
            onClick={() =>
              void send('Kiểm tra bản nháp hiện tại, xử lý lỗi và báo cáo các cảnh báo. Chờ tôi quyết định xuất video.')
            }
          >
            Nhờ AI kiểm tra
          </Button>
          <Button onClick={() => open({label: 'Bản nháp'})} icon={<MessageSquarePlus size={16} />}>
            Góp ý
          </Button>
        </div>
      </section>
      <section className={s.panel}>
        <div className={s.spread}>
          <h3>Góp ý · {notes.length}</h3>
          <Button onClick={show}>{pending ? pending + ' góp ý chưa gửi' : 'Xem tất cả'}</Button>
        </div>
        {notes
          .filter((n) => n.scene || n.beat)
          .slice(-6)
          .reverse()
          .map((n) => (
            <div key={n.id} className={s.note}>
              <div>{n.text}</div>
              <Button variant="ghost" size="sm" onClick={() => (n.scene ? jump('video', n.scene) : jump('script', n.beat))}>
                {n.label}
              </Button>
            </div>
          ))}
      </section>
      <div className={s.end}>
        <Button variant="primary" onClick={() => navigate(6)} icon={<ArrowRight size={16} />}>
          Đến bước xuất
        </Button>
      </div>
      {more && <Results slug={slug} close={() => set(false)} />}
    </div>
  );
}

export function ExportStage({navigate}: {navigate(n: number): void}) {
  const {slug, detail} = useEditor();
  const flow = useWorkflow(slug).data;
  return (
    <div className={s.scroll}>
      <div className={s.head}>
        <h2>Xuất video</h2>
        <Clapperboard />
      </div>
      <section className={s.panel}>
        <h3>
          {detail.size.width} × {detail.size.height} · MP4
        </h3>
        <p>
          {flow?.stages[4]?.completed
            ? 'Bản nháp đã qua kiểm tra. Sau khi xem, bấm Render trên thanh công cụ để xuất phiên bản mới.'
            : 'Xem lại báo cáo trước khi xuất video.'}
        </p>
        <Button onClick={() => navigate(5)}>Xem kiểm tra</Button>
      </section>
      <section className={s.panel}>
        <div className={s.spread}>
          <h3>Bản render ({detail.versions.length})</h3>
          <Link to={'/p/' + slug + '/renders'} viewTransition>
            Quản lý và so sánh ↗
          </Link>
        </div>
        {detail.versions.map((v) => (
          <div className={s.note} key={v.name}>
            <div>
              <b>{v.name}</b> · {(v.bytes / 1048576).toFixed(1)} MB
            </div>
            <span>
              {v.approved ? 'Đã duyệt' : 'Chưa duyệt'} · {v.published?.state === 'done' ? 'Đã tải lên Drive' : 'Trên máy'}
            </span>
            <a href={'/' + v.file} download>
              Tải về
            </a>
          </div>
        ))}
      </section>
    </div>
  );
}
