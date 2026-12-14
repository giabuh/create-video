import {useState, type RefObject} from 'react';
import {useQueries, useQueryClient} from '@tanstack/react-query';
import {FileCheck2, Film, Replace} from 'lucide-react';
import type {ProjectDetail, ScriptPayload, VideoWorkflow} from '../../../shared/types.ts';
import {useChatRuns} from '../../api/chat.ts';
import {api} from '../../api/client.ts';
import {isLive, useJobs} from '../../api/events.ts';
import {qk} from '../../api/hooks.ts';
import type {ProjectSender} from '../../shell/ChatBody.tsx';
import {Button, Dialog, Field, Input, Textarea, toast} from '../../ui/index.ts';
import {APPROVE_MESSAGE, canApprove, STATUS_TEXT} from './scriptView.ts';
import s from './VariantBatch.module.css';

type Variant = {slug: string; name: string; pages: string[]; status: string; published: boolean};
type Props = {variants: Variant[]; root: string; sender: RefObject<ProjectSender | null>; onRefresh(): void};
const actions = {
  change: {
    confirm: (n: number) => 'Gửi yêu cầu cho ' + n + ' video',
    title: 'Cập nhật thông tin',
    icon: Replace,
    hint: 'Tìm nội dung cũ rồi chọn các video cần sửa. Bản đã xuất và bài đăng được giữ nguyên.',
  },
  approve: {
    confirm: (n: number) => 'Duyệt ' + n + ' kịch bản',
    title: 'Duyệt kịch bản',
    icon: FileCheck2,
    hint: 'Xem lời đọc và phần chữ của từng video. Trợ lý sẽ tiếp tục dựng các bản được duyệt.',
  },
  export: {
    confirm: (n: number) => 'Xuất ' + n + ' video',
    title: 'Xuất video đã kiểm tra',
    icon: Film,
    hint: 'Xem bản nháp và đánh dấu từng video muốn xuất. Mỗi video sẽ có một bản MP4 mới.',
  },
};
type Action = keyof typeof actions;
type Review = {revision: string; lines: string[]; notices: string[]; blocked?: string; sheets?: string[]};
type Results = {frames: string[]; reviewReady: boolean; audit: {revision: string; errors: unknown[]} | null};
const base = (slug: string) => '/projects/' + encodeURIComponent(slug);
const searchable = (value: string) =>
  value
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replaceAll('đ', 'd')
    .replace(/[^\p{L}\d]/gu, '');
const line = (...parts: (string | undefined)[]) => parts.filter(Boolean).join(' · ');

function motionText(props: unknown): string[] {
  if (typeof props === 'string') return [props];
  return props && typeof props === 'object' ? Object.values(props).flatMap(motionText) : [];
}

async function loadReview(slug: string, action: Action, signal: AbortSignal): Promise<Review> {
  const path = base(slug);
  if (action === 'export') {
    const [workflow, results] = await Promise.all([
      api<VideoWorkflow>(path + '/workflow', {signal}),
      api<Results>(path + '/chat-results', {signal}),
    ]);
    const review = workflow.stages[4];
    const revision = results.audit?.revision ?? '';
    const sheets = results.reviewReady
      ? results.frames
          .filter((name) => /^reel-review-\d+\.jpg$/.test(name))
          .sort()
          .map((name) => path + '/preview/' + name + '?v=' + encodeURIComponent(revision))
      : [];
    const ready = workflow.canProduce && review.completed && revision && results.audit?.errors?.length === 0;
    return {
      revision,
      lines: [review.summary],
      sheets: ready ? sheets : [],
      notices: [
        ...review.issues.map((i) => line(i.scene, i.message)),
        ...review.tasks.filter((t) => t.title.startsWith('Đã miễn')).map((t) => line(t.title, t.scene, t.note)),
      ],
      blocked: !ready ? 'Cần kiểm tra lại bản nháp.' : !sheets.length ? 'Chưa có ảnh bản nháp để xem.' : undefined,
    };
  }

  const [payload, project] = await Promise.all([
    api<ScriptPayload>(path + '/script', {signal}),
    action === 'change' ? api<ProjectDetail>(path, {signal}) : undefined,
  ]);
  const {script, check, rev} = payload;
  const lines = (script?.beats ?? []).map((b, i) => line('Câu ' + (i + 1), b.text, b.onScreen, b.visual));
  if (project) {
    const {data, mtime} = project.storyboard;
    for (const [i, scene] of data.scenes.entries()) {
      const text = line(scene.say, scene.caption, scene.overlay?.text, ...(scene.motion ?? []).flatMap((m) => motionText(m.props)));
      if (text) lines.push(line('Cảnh ' + (i + 1), text));
    }
    for (const m of data.motion ?? []) {
      const text = line(...motionText(m.props));
      if (text) lines.push(line('Chữ trong video', text));
    }
    const cta = data.cta;
    if (cta) lines.push(line('Cuối video', cta.title, cta.phone, cta.fanpage, cta.address));
    return {revision: rev + '/' + mtime, lines, notices: []};
  }
  return {
    revision: rev ?? '',
    lines,
    notices: [...(check?.errors ?? []), ...(check?.warnings ?? [])].map((f) => f.message),
    blocked:
      canApprove(payload) && rev
        ? undefined
        : payload.broken ||
          (script?.status === 'review'
            ? 'Cần sửa trước khi duyệt.'
            : script?.status === 'approved' && !check?.approved
              ? 'Cần duyệt lại kịch bản.'
              : script
                ? STATUS_TEXT[script.status]
                : 'Chưa có kịch bản.'),
  };
}

export function VariantBatch(props: Props) {
  const [action, setAction] = useState<Action>();
  return (
    <div className={s.actions} role="group" aria-label="Thao tác với nhiều video">
      {(Object.keys(actions) as Action[]).map((key) => {
        const {icon: Icon, title} = actions[key];
        return (
          <Button size="sm" key={key} onClick={() => setAction(key)} icon={<Icon size={16} aria-hidden />}>
            {title}
          </Button>
        );
      })}
      {action && <BatchDialog key={props.root} {...props} action={action} close={() => setAction(undefined)} />}
    </div>
  );
}

function BatchDialog({action, variants, root, sender, onRefresh, close}: Props & {action: Action; close(): void}) {
  const [search, setSearch] = useState('');
  const [message, setMessage] = useState('');
  const [selected, setSelected] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [images, setImages] = useState<Record<string, boolean>>({});
  const [done, setDone] = useState<string[]>([]);
  const [pending, setPending] = useState(false);
  const qc = useQueryClient();
  const jobs = useJobs();
  const runs = useChatRuns();
  const queries = useQueries({
    queries: variants.map(({slug}) => ({
      queryKey: [...qk.workflow(slug), 'batch', root, action],
      gcTime: 0,
      retry: false,
      refetchOnWindowFocus: false,
      queryFn: ({signal}: {signal: AbortSignal}) => loadReview(slug, action, signal),
    })),
  });
  const term = searchable(search);
  const rows = variants.map((v, i) => {
    const {slug} = v;
    const query = queries[i],
      review = query.data;
    const busy =
      runs.some((r) => !r.slug || r.slug === slug) ||
      jobs.some((j) => isLive(j) && j.project === slug && ['render', 'voice', 'delete-project'].includes(j.kind));
    const waiting = review?.sheets?.some((src) => images[src] === false)
      ? 'Không tải được ảnh. Mở lại để thử lại.'
      : review?.sheets?.some((src) => !images[src])
        ? 'Đang tải ảnh bản nháp…'
        : undefined;
    const blocked = done.includes(slug)
      ? 'Đã xử lý'
      : busy
        ? 'Đang xử lý video này.'
        : query.error?.message || (query.isFetching ? 'Đang tải…' : review?.blocked || waiting);
    const checked = !!review && !blocked && selected[slug] === review.revision;
    const lines = review?.lines.filter((text) => !term || searchable(text).includes(term)) ?? [];
    return {v, query, review, blocked, checked, lines};
  });
  const targets = rows.filter((row) => row.checked);
  const n = targets.length;
  const confirm = actions[action].confirm(n);

  async function submit() {
    const route = sender.current;
    const failures: Record<string, string> = {};
    const completed: string[] = [];
    const request =
      action === 'approve'
        ? APPROVE_MESSAGE
        : [
            'Chỉ sửa video này. Rà soát lời đọc, chữ trên màn hình và các cảnh liên quan.',
            search.trim() && 'Thông tin cũ cần tìm: ' + search.trim(),
            'Yêu cầu: ' + message.trim(),
            'Giữ nguyên các biến thể khác, các bản đã xuất và lịch sử đăng. Chờ tôi duyệt lại trước khi xuất.',
          ]
            .filter(Boolean)
            .join('\n');
    setPending(true);
    // Submit independent owner decisions concurrently. Keep sends to the shared conversation ordered.
    const ready = await Promise.all(
      targets.map(async ({v: {slug}, review}) => {
        try {
          if (action === 'approve') {
            const data = await api<ScriptPayload>(base(slug) + '/script/approve', {body: {rev: review!.revision}});
            qc.setQueryData(qk.script(slug), data);
          } else if (action === 'export') {
            await api(base(slug) + '/render', {body: {reviewedRevision: review!.revision}});
          }
          return slug;
        } catch (error) {
          failures[slug] = error instanceof Error ? error.message : String(error);
          void qc.invalidateQueries({queryKey: qk.workflow(slug)});
        }
      }),
    );
    for (const slug of ready) {
      if (!slug) continue;
      if (action !== 'change') completed.push(slug);
      if (action === 'export') continue;
      try {
        if (!route?.ready || !(await route.sendTo(slug, request))) throw new Error('Mở chat và chọn tài khoản để gửi yêu cầu.');
        if (action === 'change') completed.push(slug);
      } catch (error) {
        failures[slug] =
          (action === 'approve' ? 'Đã duyệt, chưa gửi cho trợ lý. ' : '') + (error instanceof Error ? error.message : String(error));
      }
    }
    setPending(false);
    setErrors(failures);
    setDone((previous) => [...previous, ...completed]);
    setSelected({});
    onRefresh();
    if (!Object.keys(failures).length) {
      toast({
        title:
          action === 'approve'
            ? 'Đã duyệt ' + n + ' kịch bản'
            : action === 'export'
              ? 'Đã xếp hàng xuất ' + n + ' video'
              : 'Đã gửi yêu cầu cho ' + n + ' video',
        tone: 'success',
      });
      close();
    }
  }

  return (
    <Dialog
      open
      size="lg"
      title={actions[action].title}
      description={actions[action].hint}
      onOpenChange={(open) => {
        if (!open && !pending) close();
      }}
      footer={
        <>
          <Button size="sm" variant="ghost" disabled={pending} onClick={close}>
            Đóng
          </Button>
          <Button
            size="sm"
            variant="primary"
            loading={pending}
            disabled={!n || (action === 'change' && !message.trim())}
            onClick={submit}
          >
            {confirm}
          </Button>
        </>
      }
    >
      {action === 'change' && (
        <div className={s.fields}>
          <Field
            label="Tìm trong lời đọc và chữ hiển thị"
            hint={term ? rows.filter((r) => r.lines.length).length + '/' + rows.length + ' video có nội dung khớp' : undefined}
          >
            <Input
              type="search"
              value={search}
              disabled={pending}
              onChange={(e) => {
                setSearch(e.target.value);
                setSelected({});
              }}
              placeholder="Nhập thông tin cũ"
            />
          </Field>
          <Field label="Nội dung cần sửa">
            <Textarea rows={2} value={message} disabled={pending} onChange={(e) => setMessage(e.target.value)} />
          </Field>
        </div>
      )}
      {rows.map(({v, query, review, lines, blocked, checked}) => (
        <section key={v.slug} className={s.row}>
          <strong>{v.name}</strong>
          <div className={s.meta}>
            {line(v.pages.join(', '), v.status, v.published ? 'Đã đăng ít nhất một lần' : 'Chưa ghi nhận bài đăng')}
          </div>
          {review && (
            <>
              {action === 'change' && !lines.length && (
                <p className={s.meta}>{term ? 'Không tìm thấy nội dung khớp.' : 'Chưa có lời đọc hoặc chữ hiển thị.'}</p>
              )}
              {((action === 'change' && !term) || (action === 'approve' && review.blocked)) && lines.length > 0 ? (
                <details>
                  <summary>Xem nội dung</summary>
                  {lines.map((text, i) => (
                    <p key={i}>{text}</p>
                  ))}
                </details>
              ) : (
                lines.map((text, i) => <p key={i}>{text}</p>)
              )}
              {review.notices.map((text, i) => (
                <p key={i} className={s.notice}>
                  {text}
                </p>
              ))}
              {review.sheets?.map((src, i) => (
                <a key={src} href={src} target="_blank" rel="noreferrer">
                  <img
                    src={src}
                    alt={v.name + ' · Trang ' + (i + 1)}
                    onLoad={() => setImages((prev) => ({...prev, [src]: true}))}
                    onError={() => setImages((prev) => ({...prev, [src]: false}))}
                  />
                </a>
              ))}
            </>
          )}
          {errors[v.slug] && (
            <p role="alert" className={s.error}>
              {errors[v.slug]}
            </p>
          )}
          {query.error && (
            <Button size="sm" onClick={() => void query.refetch()}>
              Thử lại
            </Button>
          )}
          <label>
            <input
              type="checkbox"
              aria-label={line('Chọn ' + v.name, blocked || (action === 'export' ? 'Đã xem và muốn xuất' : undefined))}
              disabled={pending || !!blocked || !review}
              checked={checked}
              onChange={() => setSelected((prev) => ({...prev, [v.slug]: checked ? '' : review!.revision}))}
            />
            {blocked ||
              (action === 'export'
                ? 'Tôi đã xem và muốn xuất bản nháp này'
                : action === 'approve'
                  ? 'Chọn duyệt kịch bản'
                  : 'Chọn chỉnh sửa')}
          </label>
        </section>
      ))}
    </Dialog>
  );
}
