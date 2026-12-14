import {useImperativeHandle, useEffect, useRef, useState, type RefObject} from 'react';
import {useQuery, useQueryClient} from '@tanstack/react-query';
import {Link, useNavigate} from 'react-router';
import {Check, Clapperboard, ExternalLink, GitBranch, LayoutGrid, Plus, Settings2} from 'lucide-react';
import {api} from '../../api/client.ts';
import {BrandPages} from '../Settings/BrandPages.tsx';
import {qk, useBrands, useWorkflow} from '../../api/hooks.ts';
import {Button, Dialog, Field, Input, Select, VideoThumb, toast} from '../../ui/index.ts';
import {modes, variantCommand, type VariantGroup, type VariantMode, type VariantView} from '../../../shared/variants.ts';
import type {ProjectSender} from '../../shell/ChatBody.tsx';
import {useEditor} from './EditorContext.tsx';
import {VariantBatch} from './VariantBatch.tsx';
import s from './Variants.module.css';

const url = (slug: string) => '/projects/' + encodeURIComponent(slug) + '/variants';
const keys = ['variants'];
export function useVariants(slug: string, overview: boolean) {
  return useQuery({
    queryKey: [...keys, slug],
    queryFn: ({signal}) => api<VariantGroup>(url(slug), {signal}),
    refetchOnMount: 'always',
    refetchInterval: overview ? 8000 : false,
  });
}

const status: Record<string, string> = {
  broken: 'Cần kiểm tra tệp nguồn',
  brief: 'Ý tưởng',
  directions: 'Chọn hướng',
  writing: 'Viết kịch bản',
  review: 'Chờ duyệt kịch bản',
  approved: 'Đã duyệt kịch bản',
};
const modeHelp: Record<VariantMode, string> = {
  quick: 'Giữ kịch bản và bản dựng hiện tại để thay tư liệu, giọng đọc hoặc nhạc.',
  creative: 'Giữ thông điệp, đổi câu mở đầu, cách kể và hình ảnh.',
  fresh: 'Phát triển ý tưởng mới từ thông tin đã xác nhận.',
};
type Intent = {
  source: VariantView;
  action: 'assign' | 'create' | 'split' | 'post';
  page?: string;
  prompt?: string;
  mode?: VariantMode;
  attachments?: File[];
  choose?: boolean;
  fromToolbar?: boolean;
  clear?(): void;
};
export type VariantActions = {request(text: string, clear: () => void, attachments: File[]): boolean};
type Sender = RefObject<ProjectSender | null>;
const pageNames = (g: VariantGroup, v: VariantView) => g.pages.filter((p) => v.pageIds.includes(p.id)).map((p) => p.name);
export function variantLabel(g: VariantGroup, v: VariantView) {
  const names = pageNames(g, v);
  return names.length === 1 && g.variants.filter((other) => other.pageIds.includes(v.pageIds[0])).length === 1
    ? names[0]
    : [v.name, ...names].join(' · ');
}

type ActionProps = {g: VariantGroup; intent: Intent; close(): void; done(slugs: string[]): void; update(next: Intent): void};
function ActionDialog({g, intent, close, done, update}: ActionProps) {
  const {action, source, page} = intent;
  const brief = intent.prompt?.replace(variantCommand, '');
  const creating = action === 'create',
    splitting = action === 'split',
    posting = action === 'post';
  const one = posting || splitting;
  const [ids, setIds] = useState<string[]>(() =>
    one
      ? page
        ? [page]
        : splitting
          ? []
          : source.pageIds.slice(0, 1)
      : action === 'assign'
        ? [...new Set([...source.pageIds, ...(page ? [page] : [])])]
        : page
          ? [page]
          : [],
  );
  const [separate, setSeparate] = useState(true);
  const [name, setName] = useState('');
  const [version, setVersion] = useState(source.versions[0]);
  const [date, setDate] = useState(() => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10));
  const [link, setLink] = useState('');
  const [mode, setMode] = useState<VariantMode>(splitting ? 'quick' : (intent.mode ?? 'creative'));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [revision] = useState(g.revision);
  const sources = g.variants.filter(
    (v) => v.status !== 'broken' && (!splitting || (v.pageIds.length > 1 && (!page || v.pageIds.includes(page)))),
  );
  const selectable = creating || splitting || intent.fromToolbar;
  const needsSource = selectable && (intent.choose || !sources.some((v) => v.slug === source.slug));
  const labels = {
    create: ['Tạo biến thể', 'Tạo biến thể'],
    assign: ['Gán Page cho video', 'Lưu Page'],
    post: ['Ghi nhận bài đăng', 'Lưu bài đăng'],
    split: ['Sửa riêng một Page', 'Tách bản riêng'],
  }[action];
  const options = g.pages.filter((p) => !one || source.pageIds.includes(p.id));
  const fallback = splitting
    ? ('Bản riêng · ' + (options.find((p) => p.id === ids[0])?.name ?? '')).slice(0, 100)
    : 'Biến thể ' + (g.variants.length + 1);
  const submit = async () => {
    setBusy(true);
    setError('');
    try {
      const result = await api<{slug: string; slugs?: string[]}>(url(source.slug), {
        body: {
          action,
          sourceRevision: source.sourceRevision,
          revision,
          pageIds: ids,
          separate: creating && separate,
          mode,
          name: name.trim() || fallback,
          ...(posting && {version, date, url: link.trim() || undefined}),
        },
      });
      done(result.slugs ?? [result.slug]);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };
  return (
    <Dialog
      open
      title={labels[0]}
      description={needsSource ? 'Chọn video nguồn để tiếp tục.' : source.name + ' · ' + (source.hook || 'Chưa có câu mở đầu')}
      onOpenChange={(v) => {
        if (!v && !busy) close();
      }}
      footer={
        <>
          <Button variant="ghost" disabled={busy} onClick={close}>
            Hủy
          </Button>
          <Button
            variant="primary"
            onClick={() => void submit()}
            loading={busy}
            disabled={!!needsSource || (one && !ids.length) || (posting && !date)}
          >
            {intent.prompt ? (splitting ? 'Tách bản và gửi AI' : 'Tạo và gửi AI') : labels[1]}
          </Button>
        </>
      }
    >
      <div className={s.form}>
        {selectable && (sources.length > 1 || needsSource) && (
          <Field label="Video nguồn">
            <Select
              disabled={busy}
              placeholder="Chọn video"
              aria-label="Video nguồn"
              value={needsSource ? '' : source.slug}
              onChange={(slug) => update({...intent, choose: false, source: sources.find((v) => v.slug === slug)!})}
              options={sources.map((v) => ({value: v.slug, label: [variantLabel(g, v), v.hook].filter(Boolean).join(' · ')}))}
            />
          </Field>
        )}
        {intent.fromToolbar && g.pages.length > 0 && (
          <Button
            size="sm"
            disabled={busy}
            variant="ghost"
            onClick={() => update({...intent, action: creating ? 'assign' : 'create'})}
          >
            {creating ? 'Dùng chung video' : 'Tạo biến thể'}
          </Button>
        )}
        {brief && <p>Yêu cầu cho bản mới — {brief}</p>}
        {creating && (
          <Field label="Tên biến thể">
            <Input maxLength={100} placeholder={fallback} value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
        )}
        {options.length > 0 ? (
          <fieldset>
            <legend>{one ? 'Chọn một Page' : 'Page sử dụng video này'}</legend>
            {options.map((p) => (
              <label className={s.choice} key={p.id}>
                <input
                  type={one ? 'radio' : 'checkbox'}
                  name="page"
                  checked={ids.includes(p.id)}
                  onChange={(e) => setIds(one ? [p.id] : e.target.checked ? [...ids, p.id] : ids.filter((id) => id !== p.id))}
                />
                <span>
                  {p.name}
                  {p.audience && <small>{p.audience}</small>}
                </span>
              </label>
            ))}
          </fieldset>
        ) : (
          <p>
            Chưa có Page. <Link to="/settings">Thêm trong Cài đặt</Link> hoặc gán sau.
          </p>
        )}
        {creating && ids.length > 1 && (
          <label className={s.choice}>
            <input type="checkbox" checked={separate} onChange={(e) => setSeparate(e.target.checked)} />
            Mỗi Page một biến thể
          </label>
        )}
        {creating && (
          <fieldset>
            <legend>Cách tạo biến thể</legend>
            {(Object.keys(modes) as VariantMode[]).map((id) => (
              <label className={s.choice} key={id}>
                <input type="radio" name="mode" checked={mode === id} onChange={() => setMode(id)} />
                <span>
                  {modes[id]}
                  <small>{modeHelp[id]}</small>
                </span>
              </label>
            ))}
          </fieldset>
        )}
        {splitting && <p>Bản riêng kế thừa bản dựng hiện tại. Các Page khác và lịch sử đăng bài được giữ nguyên.</p>}
        {(creating || splitting) && source.sameAsExport === false && (
          <p className={s.warn}>
            Bản dựng hiện tại khác bản xuất gần nhất hoặc thiếu dữ liệu đối chiếu. Nguồn sẽ là bản dựng hiện tại.
          </p>
        )}
        {(splitting || (creating && mode === 'quick')) && source.missingScript && (
          <p className={s.warn}>Bản nguồn thiếu kịch bản. Bản mới sẽ cần viết và duyệt kịch bản trước khi dựng.</p>
        )}
        {(creating || splitting) && ids.some((id) => g.pages.find((p) => p.id === id)?.phone) && (
          <p>Chỉ dùng số đã xác nhận trong hồ sơ thương hiệu. Kiểm tra lại lời đọc và số liên hệ trước khi xuất.</p>
        )}
        {posting && (
          <>
            <Field label="Bản đã đăng">
              <Select value={version} onChange={setVersion} options={source.versions.map((v) => ({value: v, label: v + '.mp4'}))} />
            </Field>
            <Field label="Ngày đăng">
              <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </Field>
            <Field label="Liên kết bài đăng (tùy chọn)" hint="Chỉ lưu lịch sử. Bạn tự đăng video trên Facebook.">
              <Input type="url" placeholder="https://www.facebook.com/…" value={link} onChange={(e) => setLink(e.target.value)} />
            </Field>
          </>
        )}
        {error && <p role="alert">{error}</p>}
      </div>
    </Dialog>
  );
}

const unassigned = (g: VariantGroup) => g.pages.filter((p) => !g.variants.some((v) => v.pageIds.includes(p.id)));

function ProductionStatus({video: v}: {video: VariantView}) {
  const {data} = useWorkflow(v.slug);
  const step = data?.stages[data.current - 1];
  if (v.status !== 'approved') return <span>{status[v.status]}</span>;
  if (!step || (data?.current === 6 && v.sameAsExport)) return v.versions.length ? null : <span>{status[v.status]}</span>;
  return (
    <span>
      {step.title} · {step.status}
    </span>
  );
}

function Proposal({video: v, group: g}: {video: VariantView; group: VariantGroup}) {
  const base = g.variants.find((x) => x.slug === v.source);
  const shots = v.visuals ?? [];
  if (!base && !v.proposals?.length && !shots.length) return null;
  const others = g.variants.filter((x) => x.slug !== v.slug);
  const repeated = (value: string) =>
    others.filter((x) => [x.hook, ...x.directions].some((h) => h && h.trim().toLowerCase() === value.trim().toLowerCase()));
  const sameMusic = others.filter((x) => v.music && v.music === x.music);
  return (
    <details>
      <summary>{base ? 'So với ' + base.name : 'Xem hướng kể và hình ảnh'}</summary>
      {base && <p>Nguồn · {base.hook || base.name}</p>}
      {v.mode && <p>{modeHelp[v.mode]}</p>}
      {v.proposals?.map((d) => (
        <div key={d.id}>
          <p>
            <b>{d.hook}</b> · {d.premise}
          </p>
          {d.why && <p>{d.why}</p>}
          {repeated(d.hook).length > 0 && (
            <p>
              Trùng mở đầu với{' '}
              {repeated(d.hook)
                .map((x) => x.name)
                .join(', ')}
            </p>
          )}
        </div>
      ))}
      {shots.length > 0 && <p>Hình ảnh · {shots.join(' · ')}</p>}
      {sameMusic.length > 0 && <p>Dùng cùng nhạc với {sameMusic.map((x) => x.name).join(', ')}</p>}
    </details>
  );
}

function Overview({
  g,
  open,
  edit,
  sender,
  refresh,
}: {
  g: VariantGroup;
  open(slug: string): void;
  edit(i: Intent): void;
  sender: Sender;
  refresh(): void;
}) {
  const [sending, setSending] = useState(false);
  const [managing, setManaging] = useState(!g.pages.length);
  const brands = useBrands();
  const brand = brands.data?.find((b) => b.id === g.brand);
  const pending = unassigned(g);
  const {slug} = useEditor();
  const active = g.variants.find((v) => v.slug === slug)!;
  const [idea, setIdea] = useState(() => sessionStorage.getItem('studio-plan-' + g.root) ?? '');
  const request = async (targets: VariantView[]) => {
    const chat = sender.current;
    if (!chat?.ready) {
      toast({title: 'Đợi kết nối với trợ lý rồi thử lại.', tone: 'info'});
      return;
    }
    setSending(true);
    try {
      for (const v of targets) {
        const prompt =
          v.mode === 'quick'
            ? 'Giữ nội dung bản nguồn, rà soát các thay đổi cần thiết theo Page và chuẩn bị kịch bản để tôi duyệt.'
            : 'Đề xuất các hướng kịch bản, đối chiếu các bản đã có để tránh lặp. Ghi vào phần Ý tưởng để tôi chọn.';
        if (
          !(await chat.sendTo(
            v.slug,
            [
              'Cho ' + variantLabel(g, v) + '.',
              idea,
              targets.length > 1
                ? 'Các bản cùng đợt: ' +
                  targets.map((t) => variantLabel(g, t)).join(', ') +
                  '. Đọc lại các hướng khác trước khi lưu để tránh trùng.'
                : '',
              prompt,
            ]
              .filter(Boolean)
              .join(' '),
          ))
        )
          throw new Error('Chưa gửi được cho ' + v.name + '. Hãy thử lại trong chat.');
      }
      if (targets.length > 1) sessionStorage.removeItem('studio-plan-' + g.root);
      toast({title: 'Đã gửi yêu cầu cho ' + targets.length + ' video', tone: 'success'});
    } catch (e) {
      toast({title: (e as Error).message, tone: 'error'});
    } finally {
      setSending(false);
    }
  };
  const briefs = g.variants.filter((v) => v.status === 'brief' && !v.versions.length);
  const batch = g.variants.map((v) => ({
    slug: v.slug,
    name: v.name,
    pages: pageNames(g, v),
    status: v.versions.length ? 'Đã xuất · ' + status[v.status] : status[v.status],
    published: g.posts.some((p) => p.slug === v.slug),
  }));
  return (
    <section className={s.overview} aria-label="Tổng quan video">
      <div className={s.heading}>
        <div>
          <h1>Video trong dự án</h1>
          <p>
            {g.variants.length} biến thể ·{' '}
            {g.pages.length
              ? 'Đã gán ' + (g.pages.length - pending.length) + ' trong ' + g.pages.length + ' Page'
              : 'Chưa thiết lập Page'}
          </p>
        </div>
        {brand ? (
          <Button
            variant="ghost"
            size="sm"
            aria-expanded={managing}
            aria-controls="project-pages"
            icon={<Settings2 size={16} />}
            onClick={() => setManaging(!managing)}
          >
            {managing ? 'Ẩn danh sách Page' : 'Quản lý Page'}
          </Button>
        ) : (
          <Link to="/settings">Quản lý Page</Link>
        )}
      </div>
      {brand && (
        <div id="project-pages" hidden={!managing} className={s.pages}>
          <BrandPages summary={brand} disabled={false} />
        </div>
      )}
      {g.variants.length > 1 && <VariantBatch variants={batch} root={g.root} sender={sender} onRefresh={refresh} />}
      {briefs.length > 1 && (
        <div className={s.initial}>
          <Field label="Ý tưởng chung" hint="Hai video có thể chạy song song. Mở nhánh trong chat để xem từng lượt.">
            <Input placeholder="Nội dung cần giới thiệu cho các Page" value={idea} onChange={(e) => setIdea(e.target.value)} />
          </Field>
          <Button size="sm" disabled={sending || !idea.trim()} variant="primary" onClick={() => void request(briefs)}>
            Đề xuất cho {briefs.length} video
          </Button>
        </div>
      )}
      <div className={s.list}>
        {g.variants.map((v) => {
          const latest = v.versions[0];
          const posts = g.posts.filter((p) => p.slug === v.slug);
          const names = pageNames(g, v);
          const awaiting = g.pages
            .filter((p) => v.pageIds.includes(p.id) && !posts.some((post) => post.pageId === p.id && post.version === latest))
            .map((p) => p.name);
          return (
            <article key={v.slug} className={s.row}>
              <div className={s.thumb}>
                {latest ? (
                  <VideoThumb src={'/projects/' + v.slug + '/' + latest + '.mp4'} label={v.name} playable contain />
                ) : (
                  <Clapperboard size={24} />
                )}
              </div>
              <div className={s.content}>
                <div className={s.meta}>
                  <b>{names.join(', ') || 'Chưa gán Page'}</b>
                  <ProductionStatus video={v} />
                  {latest && (
                    <span className={s.ok}>
                      <Check size={15} />
                      Đã xuất · {latest}
                    </span>
                  )}
                </div>
                <h2>{v.hook || v.name}</h2>
                <p>{[v.hook && v.name, v.mode && modes[v.mode], v.voice, v.music].filter(Boolean).join(' · ')}</p>
                <Proposal video={v} group={g} />
                {latest && v.sameAsExport === false && <p>Bản dựng hiện tại khác bản xuất hoặc thiếu dữ liệu đối chiếu.</p>}
                {latest && (
                  <small>
                    {!v.pageIds.length
                      ? 'Chưa chọn nơi đăng'
                      : awaiting.length
                        ? 'Chưa ghi nhận đăng ' + latest + ' trên ' + awaiting.join(', ')
                        : 'Đã đăng ' + latest + ' trên tất cả Page đã gán'}
                  </small>
                )}
                {posts.map((p, i) => (
                  <div key={i} className={s.post}>
                    {p.pageName} · {p.version} · {p.date.split('-').reverse().join('/')}{' '}
                    {p.url && (
                      <a href={p.url} target="_blank" rel="noreferrer">
                        Bài đăng <ExternalLink size={13} />
                      </a>
                    )}
                  </div>
                ))}
              </div>
              <div className={s.actions}>
                <Button size="sm" onClick={() => open(v.slug)}>
                  {latest && v.status === 'approved' ? 'Mở video' : 'Mở kịch bản'}
                </Button>
                {!latest && ['brief', 'writing'].includes(v.status) && (
                  <Button size="sm" variant="primary" disabled={sending} onClick={() => void request([v])}>
                    Nhờ AI đề xuất
                  </Button>
                )}
                {!!g.pages.length && (
                  <Button size="sm" variant="ghost" onClick={() => edit({source: v, action: 'assign'})}>
                    Gán Page
                  </Button>
                )}
                {v.pageIds.length > 1 && (
                  <Button size="sm" icon={<GitBranch size={15} />} variant="ghost" onClick={() => edit({source: v, action: 'split'})}>
                    Sửa riêng Page
                  </Button>
                )}
                {latest && v.pageIds.length > 0 && (
                  <Button size="sm" variant="ghost" onClick={() => edit({source: v, action: 'post'})}>
                    Ghi nhận bài đăng
                  </Button>
                )}
              </div>
            </article>
          );
        })}
        {pending.map((p) => (
          <div className={s.row} key={p.id}>
            <div className={s.content}>
              <h2>{p.name} chưa có video</h2>
              <p>Dùng {active.name} hoặc tạo cách kể riêng cho Page này.</p>
            </div>
            <div className={s.buttons}>
              <Button size="sm" onClick={() => edit({source: active, action: 'assign', page: p.id})}>
                Dùng chung video
              </Button>
              <Button
                size="sm"
                icon={<Plus size={16} />}
                variant="primary"
                onClick={() => edit({source: active, action: 'create', page: p.id})}
              >
                Tạo biến thể
              </Button>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

export function VariantWorkspace({
  actions,
  group: g,
  overview,
  sender,
  children,
}: {
  actions: RefObject<VariantActions | null>;
  group: VariantGroup;
  overview: boolean;
  sender: Sender;
  children: React.ReactNode;
}) {
  const {slug, save, detail} = useEditor();
  const nav = useNavigate(),
    qc = useQueryClient();
  const [intent, setIntent] = useState<Intent>();
  const [target, setTarget] = useState<{page: string; text: string; clear(): void}>();
  const [dispatching, setDispatching] = useState(false);
  const [later, setLater] = useState(false);
  const tabs = useRef<HTMLDivElement>(null);
  const active = g.variants.find((v) => v.slug === slug)!;
  const pending = unassigned(g);
  const version = detail.versions[0]?.name;
  const refresh = () => void qc.invalidateQueries({queryKey: keys});
  useEffect(() => {
    if (active.status !== 'broken' && version !== active.versions[0]) void qc.invalidateQueries({queryKey: keys});
  }, [version, active.versions, active.status, qc]);
  useEffect(() => {
    tabs.current?.querySelector('[aria-current]')?.scrollIntoView({inline: 'nearest', block: 'nearest'});
  }, [slug, overview]);
  const change = async (next: string) => {
    try {
      await save.flush();
      void nav('/p/' + next);
    } catch (e) {
      toast({title: (e as Error).message, tone: 'error'});
    }
  };
  const edit = (next: Intent) => {
    void save
      .flush()
      .then(async () => {
        const fresh = await qc.fetchQuery({
          queryKey: [...keys, slug],
          staleTime: 0,
          queryFn: ({signal}) => api<VariantGroup>(url(slug), {signal}),
        });
        const source = fresh.variants.find((v) => v.slug === next.source.slug);
        if (!source || fresh.revision !== g.revision) throw new Error('Danh sách đã thay đổi. Hãy chọn lại video.');
        setIntent({...next, source});
      })
      .catch((e) => toast({title: e.message, tone: 'error'}));
  };
  useImperativeHandle(actions, () => ({
    request(text, clear, attachments) {
      const normalized = text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replaceAll('đ', 'd');
      const pageNumber = normalized.match(/\bpage\s*(?:thu\s*)?(\d+)\b/);
      const matches = g.pages
        .filter((p) => text.toLowerCase().includes(p.name.toLowerCase()))
        .sort((a, b) => b.name.length - a.name.length);
      const named = matches.filter(
        (p) => !matches.some((x) => x !== p && x.name.length > p.name.length && x.name.toLowerCase().includes(p.name.toLowerCase())),
      );
      const page = named.length === 1 ? named[0] : named.length === 0 && pageNumber ? g.pages[Number(pageNumber[1]) - 1] : undefined;
      const command = variantCommand.test(text);
      const modeHint = normalized.replace(variantCommand, '');
      const mode = /^nhanh\b/.test(modeHint) ? 'quick' : /^(?:hoan toan moi|moi)\b/.test(modeHint) ? 'fresh' : 'creative';
      const newVideo =
        command ||
        /\b(?:tao|lam|dung|viet)\b.*\b(?:bien the|ban khac|ban moi|them.*(?:video|ban|page)|video.*page thu)\b/.test(normalized);
      const pageEdit =
        !newVideo &&
        /\b(?:sua|doi|thay|cap nhat|tach)\b/.test(normalized) &&
        (page || /\bpage\b/.test(normalized)) &&
        !/tat ca/.test(normalized);
      const candidates = page ? g.variants.filter((v) => v.pageIds.includes(page.id)) : [];
      if (
        pageEdit &&
        page &&
        (candidates.length > 1 ||
          (candidates.length === 1 && candidates[0].pageIds.length === 1 && (overview || candidates[0].slug !== slug)))
      ) {
        setTarget({page: page.id, text, clear});
        return true;
      }
      if (pageEdit && page && candidates.length === 0) {
        edit({source: active, action: 'create', page: page.id, choose: overview && g.variants.length > 1, prompt: text, clear});
        return true;
      }
      const split = pageEdit && (page ? candidates[0]?.pageIds.length > 1 : active.pageIds.length > 1);
      if (!newVideo && !split) return false;
      const sources = g.variants.filter(
        (v) => v.status !== 'broken' && (!split || (v.pageIds.length > 1 && (!page || v.pageIds.includes(page.id)))),
      );
      const source = sources.find((v) => v.slug === slug) ?? sources[0];
      if (!source) return false;
      edit({
        source,
        choose: sources.length > 1 && (overview || (!!page && g.variants.filter((v) => v.pageIds.includes(page.id)).length > 1)),
        action: split ? 'split' : 'create',
        mode: command ? mode : undefined,
        attachments,
        page: page?.id,
        prompt: text,
        clear,
      });
      return true;
    },
  }));
  return (
    <>
      <nav className={s.nav} aria-label="Biến thể video">
        <button aria-current={overview ? 'page' : undefined} onClick={() => void change(slug + '?overview=1')}>
          <LayoutGrid size={16} />
          Tổng quan
        </button>
        <div ref={tabs}>
          {g.variants.map((v) => (
            <button
              key={v.slug}
              title={variantLabel(g, v)}
              aria-current={!overview && v.slug === slug ? 'page' : undefined}
              onClick={() => void change(v.slug)}
            >
              <span>{variantLabel(g, v)}</span>
              {v.versions.length > 0 && <Check size={14} aria-hidden />}
            </button>
          ))}
        </div>
        <button
          onClick={() => edit({action: 'create', source: active, fromToolbar: true, choose: overview && g.variants.length > 1})}
          aria-label="Thêm biến thể"
        >
          <Plus size={16} />
          Thêm
        </button>
      </nav>
      {!overview && !later && version && pending.length > 0 && (
        <div className={s.prompt}>
          <span>Còn {pending.length} Page chưa có video.</span>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => edit({action: 'create', source: active, page: pending.length === 1 ? pending[0].id : undefined})}
          >
            Tạo biến thể
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => edit({action: 'assign', source: active, page: pending.length === 1 ? pending[0].id : undefined})}
          >
            Dùng chung video
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setLater(true)}>
            Để sau
          </Button>
        </div>
      )}
      {overview ? <Overview g={g} open={change} edit={edit} sender={sender} refresh={refresh} /> : children}
      {target && (
        <Dialog
          open
          title="Chọn video cần sửa"
          description={target.text}
          onOpenChange={(open) => {
            if (!open && !dispatching) setTarget(undefined);
          }}
        >
          <div className={s.form}>
            {g.variants
              .filter((v) => v.pageIds.includes(target.page))
              .map((v) => (
                <Button
                  key={v.slug}
                  disabled={dispatching}
                  onClick={async () => {
                    if (v.pageIds.length > 1) {
                      setTarget(undefined);
                      edit({source: v, action: 'split', page: target.page, prompt: target.text, clear: target.clear});
                      return;
                    }
                    setDispatching(true);
                    try {
                      await save.flush();
                      const chat = sender.current;
                      if (!chat?.ready || !(await chat.sendTo(v.slug, target.text)))
                        throw new Error('Chưa gửi được yêu cầu. Hãy thử lại trong chat.');
                      target.clear();
                      setTarget(undefined);
                      if (overview || slug !== v.slug) void change(v.slug);
                    } catch (e) {
                      toast({title: (e as Error).message, tone: 'error'});
                    } finally {
                      setDispatching(false);
                    }
                  }}
                >
                  {v.name}
                  {v.pageIds.length > 1 ? ' · Tách bản riêng' : ' · Gửi yêu cầu'}
                </Button>
              ))}
          </div>
        </Dialog>
      )}
      {intent && (
        <ActionDialog
          key={intent.action + '/' + intent.source.slug + '/' + !!intent.choose}
          update={setIntent}
          intent={intent}
          g={g}
          close={() => setIntent(undefined)}
          done={async (slugs) => {
            setIntent(undefined);
            refresh();
            void qc.invalidateQueries({queryKey: qk.projects});
            toast({
              title: {create: 'Đã tạo biến thể', assign: 'Đã lưu Page', split: 'Đã tách bản riêng', post: 'Đã ghi nhận bài đăng'}[
                intent.action
              ],
              tone: 'success',
            });
            if (intent.prompt) {
              const chat = sender.current;
              for (const id of slugs) {
                if (
                  !chat?.ready ||
                  !(await chat.sendTo(
                    id,
                    variantCommand.test(intent.prompt)
                      ? '/bien-the Bản mới đã được tạo tại projects/' +
                          id +
                          '. Chỉ làm trên bản này theo lựa chọn đã xác nhận. ' +
                          (intent.prompt.replace(variantCommand, '') || 'Đề xuất hướng phù hợp cho bản này.')
                      : 'Biến thể đã được tạo. Chỉ thực hiện phần nội dung trên bản mới này. Yêu cầu ban đầu của tôi: ' +
                          intent.prompt,
                    intent.attachments,
                  ))
                ) {
                  toast({title: 'Đã tạo bản riêng. Chưa gửi được yêu cầu cho trợ lý.', tone: 'error'});
                  return;
                }
              }
              intent.clear?.();
            }
            if (slugs.length > 1) void change(slug + '?overview=1');
            else if ((!overview || intent.prompt) && slugs[0] !== slug) void change(slugs[0]);
          }}
        />
      )}
    </>
  );
}
