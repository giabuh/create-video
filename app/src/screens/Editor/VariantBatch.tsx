import {useState, type RefObject} from 'react';
import {useQueries, useQueryClient} from '@tanstack/react-query';
import {FileCheck2, Film, Replace} from 'lucide-react';
import type {ProjectDetail, ScriptPayload, Storyboard, VideoWorkflow} from '../../../shared/types.ts';
import {useChatRuns} from '../../api/chat.ts';
import {api} from '../../api/client.ts';
import {isLive, useJobs} from '../../api/events.ts';
import {qk} from '../../api/hooks.ts';
import type {ProjectSender} from '../../shell/ChatBody.tsx';
import {Button, Dialog, Field, Input, Textarea, toast} from '../../ui/index.ts';
import {APPROVE_MESSAGE, canApprove, searchable, STATUS_TEXT} from './scriptView.ts';
import {FreshTemplates, useTemplateLibrary} from './ExportConfirm.tsx';
import {pendingTemplates} from './sceneTemplateUse.ts';
import s from './VariantBatch.module.css';

type Variant = {slug: string; name: string; pages: string[]; status: string; published: boolean};
type Props = {variants: Variant[]; root: string; sender: RefObject<ProjectSender | null>; onRefresh(): void};
const actions = {
  change: {
    confirm: (n: number) => 'Gửi yêu cầu cho ' + n + ' video',
    title: 'Cập nhật thông tin',
    success: (n: number) => 'Đã gửi yêu cầu cho ' + n + ' video',
    checkbox: 'Chọn chỉnh sửa',
    icon: Replace,
    hint: 'Tìm nội dung cũ rồi chọn các video cần sửa. Bản đã xuất và bài đăng được giữ nguyên.',
  },
  approve: {
    confirm: (n: number) => 'Duyệt ' + n + ' kịch bản',
    title: 'Duyệt kịch bản',
    success: (n: number) => 'Đã duyệt ' + n + ' kịch bản',
    checkbox: 'Chọn duyệt kịch bản',
    icon: FileCheck2,
    hint: 'Xem lời đọc và phần chữ của từng video. Trợ lý sẽ tiếp tục dựng các bản được duyệt.',
  },
  export: {
    confirm: (n: number) => 'Xuất ' + n + ' video',
    title: 'Xuất video đã kiểm tra',
    success: (n: number) => 'Đã xếp hàng xuất ' + n + ' video',
    checkbox: 'Tôi đã xem và muốn xuất bản nháp này',
    icon: Film,
    hint: 'Xem bản nháp và đánh dấu từng video muốn xuất. Mỗi video sẽ có một bản MP4 mới.',
  },
};
type Action = keyof typeof actions;
type Review = {revision: string; lines: string[]; notices: string[]; blocked?: string; sheets?: string[]; storyboard?: Storyboard};
type Results = {frames: string[]; reviewReady: boolean; audit: {revision: string; errors: unknown[]} | null};
const base = (slug: string) => '/projects/' + encodeURIComponent(slug);
const searchKey = (value: string) => searchable(value).replace(/[^\p{L}\d]/gu, '');
const line = (...parts: (string | undefined)[]) => parts.filter(Boolean).join(' · ');

function motionText(props: unknown): string[] {
  if (typeof props === 'string') return [props];
  return props && typeof props === 'object' ? Object.values(props).flatMap(motionText) : [];
}

async function loadReview(slug: string, action: Action, signal: AbortSignal): Promise<Review> {
  const path = base(slug);
  if (action === 'export') {
    const [workflow, results, project] = await Promise.all([
      api<VideoWorkflow>(path + '/workflow', {signal}),
      api<Results>(path + '/chat-results', {signal}),
      api<ProjectDetail>(path, {signal}), // export accepts the new scene templates it uses: listed per video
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
      storyboard: project.storyboard.data,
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
  // read only when a video to export uses a scene template; until then those videos wait
  const library = useTemplateLibrary(queries.map((q) => q.data?.storyboard));
  const term = searchKey(search);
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
    const fresh = pendingTemplates(review?.storyboard, library);
    const blocked = done.includes(slug)
      ? 'Đã xử lý'
      : busy
        ? 'Đang xử lý video này.'
        : query.error?.message || (query.isFetching ? 'Đang tải…' : review?.blocked || waiting
          || (fresh.state === 'loading' ? 'Đang tải danh sách mẫu cảnh mới…' : undefined));
    const checked = !!review && !blocked && selected[slug] === review.revision;
    const lines = review?.lines.filter((text) => !term || searchKey(text).includes(term)) ?? [];
    return {v, query, review, blocked, checked, lines, fresh};
  });
  const targets = rows.filter((row) => row.checked);
  const n = targets.length;
  const labels = actions[action];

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
      toast({title: labels.success(n), tone: 'success'});
      close();
    }
  }

  return (
    <Dialog
      open
      size="lg"
      title={labels.title}
      description={labels.hint}
      onOpenChange={(open) => {
        if (!open && !pending) close();
      }}
      footer={
        <>
          {/* first focus here, not on the close button whose tooltip would cover the corner */}
          <Button size="sm" variant="ghost" data-autofocus disabled={pending} onClick={close}>
            Đóng
          </Button>
          <Button
            size="sm"
            variant="primary"
            loading={pending}
            disabled={!n || (action === 'change' && !message.trim())}
            onClick={submit}
          >
            {labels.confirm(n)}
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
      {rows.map(({v, query, review, lines, blocked, checked, fresh}) => (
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
              <ReviewLines lines={lines} collapsed={(action === 'change' && !term) || (action === 'approve' && !!review.blocked)} />
              {review.notices.map((text, i) => (
                <p key={i} className={s.notice}>
                  {text}
                </p>
              ))}
              {fresh.state === 'failed' && (
                <p className={s.notice}>Chưa tải được danh sách mẫu cảnh mới của video này. Nếu xuất, các mẫu cảnh mới trong video sẽ được duyệt vào thư viện.</p>
              )}
              {fresh.list.length > 0 && <FreshTemplates list={fresh.list} lead
                hint="Chưa ưng mẫu nào? Bỏ chọn video này, mở cảnh dùng mẫu đó rồi bấm “Loại mẫu này”." />}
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
            {blocked || labels.checkbox}
          </label>
        </section>
      ))}
    </Dialog>
  );
}

function ReviewLines({lines, collapsed}: {lines: string[]; collapsed: boolean}) {
  const content = lines.map((text, i) => <p key={i}>{text}</p>);
  if (!collapsed || !lines.length) return content;
  return (
    <details>
      <summary>Xem nội dung</summary>
      {content}
    </details>
  );
}
