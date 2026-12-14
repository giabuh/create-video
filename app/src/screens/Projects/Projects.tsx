import {useId, useMemo, useState} from 'react';
import {Link, useNavigate} from 'react-router';
import {RadioGroup} from 'radix-ui';
import {Clapperboard, Film, FolderPlus, MoreVertical, Plus} from 'lucide-react';
import type {ProjectStatus, ProjectSummary} from '../../../shared/types.ts';
import {slugify} from '../../../shared/slugify.ts';
import {useJobs} from '../../api/events.ts';
import type {VideoStyleInfo} from '../../../shared/sceneTemplates.ts';
import {useBrands, useCancelDelete, useCreateProject, useDeleteProject, useProjects, useSceneTemplates, useVoices} from '../../api/hooks.ts';
import {Button, Chip, Dialog, DropdownMenu, EmptyState, ErrorState, Field, IconButton, Input, PageHeader, ProgressBar, Segmented, Select, Skeleton, VideoThumb, fmtRelTime, fmtSec, toast} from '../../ui/index.ts';
import type {Tone} from '../../ui/index.ts';
import {DeleteProjectDialog} from './DeleteProjectDialog.tsx';
import {KINDS, loadPrefs, savePrefs} from './newVideoPrefs.ts';
import {StyleChoices} from './StyleChoices.tsx';
import type {VideoFormat, VideoKind} from './newVideoPrefs.ts';
import s from './Projects.module.css';

type Filter = 'all' | 'doing' | 'approved' | 'new';

const matches = (st: ProjectStatus, f: Filter) => f === 'all' || (f === 'doing' ? st === 'rendering' || st === 'draft' : f === 'approved' ? st === 'approved' : st === 'new');

function statusChip(p: ProjectSummary): React.JSX.Element {
  const v = p.latest ? ` v${p.latest.n}` : '';
  const [tone, text]: [Tone, string] =
    p.status === 'deleting' ? (p.deleting?.state === 'failed' ? ['danger', 'Xoá dở: lỗi Drive'] : ['info', 'Đang xoá']) :
    p.status === 'rendering' ? ['accent', 'Đang render'] :
    p.status === 'approved' ? ['success', `Đã duyệt${p.approved ? ` ${p.approved.replace(/^reel-/, '')}` : v}`] :
    p.status === 'draft' ? ['warning', `Chưa duyệt${v}`] : ['neutral', 'Chưa render'];
  return <Chip tone={tone} icon={p.status === 'rendering' ? <Film size={14} aria-hidden /> : undefined}>{text}</Chip>;
}

const cap = (v: string) => v.charAt(0).toUpperCase() + v.slice(1);

function Card({p}: {p: ProjectSummary}): React.JSX.Element {
  const meta = [`${p.sceneCount} cảnh`, p.totalSeconds != null ? fmtSec(p.totalSeconds) : 'chưa tạo giọng', p.voice && cap(p.voice)].filter(Boolean).join(' · ');
  const [askDelete, setAskDelete] = useState(false);
  const retry = useDeleteProject(p.slug), cancel = useCancelDelete(p.slug);
  const deleting = p.status === 'deleting';
  const failed = p.deleting?.state === 'failed';
  const job = useJobs().find((j) => j.kind === 'delete-project' && j.project === p.slug && (j.state === 'running' || j.state === 'queued'));
  const inner = (
    <>
      <div className={s.thumb}>
        {p.latest ? <VideoThumb aspect="16 / 9" contain src={`/${p.latest.file}`} label={p.firstCaption || 'Video'} />
          : <div className={s.poster}><Clapperboard size={30} aria-hidden /><span>{p.firstCaption || 'Video mới'}</span></div>}
        <span className={s.format}>{p.size.width > p.size.height ? 'Ngang' : 'Dọc'}</span>
      </div>
      <div className={s.meta}>
        <span className={s.name} title={p.slug}>{p.slug}</span>
        <div className={s.sub}>{meta}</div>
        <div className={s.row}>{statusChip(p)}<span className={s.sub}>Sửa {fmtRelTime(p.mtime)}</span></div>
      </div>
    </>
  );
  const fail = (e: {message: string}) => toast({title: 'Không thực hiện được', description: e.message, tone: 'error'});
  return (
    <div className={s.cardWrap}>
      {deleting
        ? <div className={s.card} aria-disabled>{inner}</div>
        : <Link to={`/p/${encodeURIComponent(p.slug)}`} className={s.card}>{inner}</Link>}
      {deleting && !failed && (
        <div className={s.delBar}>
          <ProgressBar value={job?.progress ?? null} size="sm" label={`Đang xoá ${p.slug}`} />
          <span className={s.sub} title={job?.step}>{job?.step || 'Đang xoá…'}</span>
        </div>
      )}
      {failed && (
        <div className={s.failBar}>
          <span className={s.sub} title={p.deleting?.error}>{p.deleting?.error ?? 'Đẩy lên Drive lỗi'}</span>
          <Button size="sm" variant="danger" loading={retry.isPending} onClick={() => retry.mutate(undefined, {onError: fail})}>Thử lại</Button>
          <Button size="sm" variant="ghost" loading={cancel.isPending} onClick={() => cancel.mutate(undefined, {onError: fail})}>Huỷ xoá</Button>
        </div>
      )}
      {!deleting && (
        <div className={s.menuBtn}>
          <DropdownMenu align="end" trigger={<IconButton size="sm" label={`Tuỳ chọn ${p.slug}`} icon={<MoreVertical size={18} aria-hidden />} />}
            items={[{label: 'Xoá dự án', danger: true, onSelect: () => setAskDelete(true)}]} />
        </div>
      )}
      {askDelete && <DeleteProjectDialog slug={p.slug} open={askDelete} onOpenChange={setAskDelete} />}
    </div>
  );
}

/** The styles are read only once the creator asks to choose one; until then, and when they cannot be read, the assistant picks. */
function StylePick({kind, value, onChange}: {kind: VideoKind; value: VideoStyleInfo | null; onChange(v: VideoStyleInfo | null): void}): React.JSX.Element {
  const library = useSceneTemplates();
  if (library.isPending) return <Skeleton height={76} radius={10} />;
  if (!library.data?.styles.length) return <p className={s.sub} role="status">Chưa xem được các phong cách. AI sẽ tự chọn cho video này.</p>;
  return <StyleChoices auto label="Phong cách video" styles={library.data.styles} templates={library.data.templates} kind={kind} value={value?.id ?? null} onChange={onChange} />;
}

export function NewDialog({open, onOpenChange, idea = ''}: {open: boolean; onOpenChange(o: boolean): void; idea?: string}): React.JSX.Element {
  const nav = useNavigate();
  const brands = useBrands(), voices = useVoices();
  const create = useCreateProject();
  const [name, setName] = useState(() => idea.replace(/\s+/g, ' ').trim().slice(0, 54));
  const [pageIds,setPageIds]=useState<string[]>([]);
  const [prefs] = useState(loadPrefs);
  const kindLabel = useId();
  const [kind, setKind] = useState<VideoKind>(prefs.kind);
  const [brand, setBrand] = useState<string | null>(null);
  const [voice, setVoice] = useState<string | null>(null);
  const [format, setFormat] = useState<VideoFormat>(prefs.format);
  const [err, setErr] = useState<string>();
  const [style, setStyle] = useState<VideoStyleInfo | null>(null); // null = the assistant picks
  const [styleOpen, setStyleOpen] = useState(false);
  // fall back to the server defaults (first entry marked default) until the user picks
  const brandV = brand ?? brands.data?.find((b) => b.isDefault)?.id ?? brands.data?.[0]?.id ?? null;
  const pages=brands.data?.find(b=>b.id===brandV)?.brand.pages??[];
  const voiceV = voice ?? voices.data?.find((v) => v.isDefault)?.name ?? voices.data?.[0]?.name ?? null;
  const longName = slugify(name).length > 64;
  const valid = /[\p{L}\p{N}]/u.test(name) && !longName;
  const submit = () => {
    if (!valid || create.isPending) return;
    setErr(undefined);
    create.mutate({name: name.trim(), pageIds, kind, format, videoStyle: style?.id, brand: brandV ?? undefined, voice: voiceV ?? undefined}, {
      onSuccess: (p) => {
        savePrefs(kind, format);
        if (idea) {
          try {
            sessionStorage.setItem((pageIds.length>1?'studio-plan-':'studio-idea-') + p.slug, idea);
            sessionStorage.removeItem('studio-home-idea');
          } catch {
            toast({tone: 'error', title: 'Trình duyệt không cho lưu ý tưởng', description: 'Đã tạo dự án. Hãy nhập lại ý tưởng trong trình biên tập.'});
          }
        }
        void nav('/p/'+encodeURIComponent(p.slug)+(pageIds.length>1?'?overview=1':''));
      },
      onError: (e) => setErr(e.status === 409 ? 'Đã có dự án tên này' : e.message),
    });
  };
  return (
    <Dialog open={open} onOpenChange={v => { if (!create.isPending) onOpenChange(v); }} title="Dự án mới" description={idea ? 'Ý tưởng sẽ được chuyển sang bước đầu tiên để bạn xem lại.' : 'Chọn loại video, thương hiệu và giọng đọc.'}
      footer={<><Button variant="ghost" onClick={() => onOpenChange(false)}>Huỷ</Button><Button variant="primary" loading={create.isPending} loadingText="Đang tạo…" disabled={!valid} onClick={submit}>Tạo dự án</Button></>}>
      <form className={s.form} onSubmit={(e) => { e.preventDefault(); submit(); }}>
        <Field label="Tên dự án" error={longName ? 'Tên thư mục tối đa 64 ký tự' : err} hint={name.trim() ? `Thư mục: projects/${slugify(name)}` : undefined}>
          <Input value={name} autoFocus onChange={(e) => { setName(e.target.value); setErr(undefined); }} placeholder="vd. Khai giảng lớp mới" />
        </Field>
        <div className={s.kinds}>
          <span id={kindLabel} className={s.kindLabel}>Loại video</span>
          {/* Radix moves focus on arrow keys but selects only while the key is still held; selecting on focus makes it certain (Tab lands on the checked card) */}
          <RadioGroup.Root className={s.kindGroup} value={kind} onValueChange={(v) => setKind(v === 'knowledge' ? 'knowledge' : 'ad')} aria-labelledby={kindLabel}>
            {KINDS.map((k) => (
              <RadioGroup.Item key={k.value} value={k.value} className={s.kind} onFocus={() => setKind(k.value)}>
                <span className={s.kindMark} aria-hidden />
                <span className={s.kindText}><b>{k.title}</b><span>{k.hint}</span></span>
              </RadioGroup.Item>
            ))}
          </RadioGroup.Root>
        </div>
        <Field label="Khổ"><Segmented className={s.formatPick} aria-label="Khổ video" value={format} onChange={(v) => setFormat(v === 'ngang' ? 'ngang' : 'doc')} options={[{value: 'doc' as const, label: 'Dọc 9:16'}, {value: 'ngang' as const, label: 'Ngang 16:9'}]} /></Field>
        <Field label="Thương hiệu"><Select value={brandV} onChange={id=>{setBrand(id);setPageIds([])}} options={(brands.data ?? []).map((b) => ({value: b.id, label: b.brand.name || b.id}))} placeholder="Chọn thương hiệu" /></Field>
        {!!pages.length&&<fieldset className={s.pageChoices}><legend>Page đăng video</legend>
          <p>Mỗi Page đã chọn có một bản riêng. Bạn cũng có thể gán sau.</p>
          {pages.map(p=><label key={p.id}><input type="checkbox" checked={pageIds.includes(p.id)}
            onChange={e=>setPageIds(e.target.checked?[...pageIds,p.id]:pageIds.filter(id=>id!==p.id))}/>{p.name}</label>)}
        </fieldset>}
        <Field label="Giọng"><Select value={voiceV} onChange={setVoice} options={(voices.data ?? []).map((v) => ({value: v.name, label: cap(v.name)}))} placeholder="Chọn giọng" /></Field>
        <div className={s.styleRow}>
          <span>Phong cách: <b>{style?.title ?? 'AI tự chọn'}</b></span>
          <Button size="sm" variant="ghost" aria-expanded={styleOpen} onClick={() => setStyleOpen(!styleOpen)}>{styleOpen ? 'Xong' : 'Đổi'}</Button>
        </div>
        {styleOpen && <StylePick kind={kind} value={style} onChange={setStyle} />}
        <button type="submit" hidden />
      </form>
    </Dialog>
  );
}

export function ProjectsScreen(): React.JSX.Element {
  const {data, isPending, error, refetch} = useProjects();
  const [filter, setFilter] = useState<Filter>('all');
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [gen, setGen] = useState(0); // remount on open (fresh form), never on close (keeps the exit animation)
  const openNew = () => { setGen((g) => g + 1); setOpen(true); };
  const count = (f: Filter) => (data ?? []).filter((p) => matches(p.status, f)).length;
  const shown = useMemo(() => {
    const t = q.trim().toLowerCase();
    return (data ?? []).filter((p) => matches(p.status, filter) && (!t || p.slug.toLowerCase().includes(t) || p.firstCaption.toLowerCase().includes(t)));
  }, [data, filter, q]);
  const newBtn = <Button variant="primary" icon={<Plus size={18} aria-hidden />} onClick={openNew}>Dự án mới</Button>;

  let body: React.JSX.Element;
  if (error) body = <ErrorState error={error} onRetry={() => void refetch()} />;
  else if (isPending) body = <div className={s.grid}>{[0, 1, 2, 3].map((i) => <Skeleton key={i} height={290} radius={14} />)}</div>;
  else if (data.length === 0) body = <EmptyState icon={<FolderPlus size={28} />} title="Chưa có dự án nào" description="Chọn mẫu, thương hiệu và giọng đọc để bắt đầu." action={newBtn} />;
  else body = (
    <>
      <div className={s.tools}>
        <Segmented<Filter> className={s.statusFilter} aria-label="Lọc dự án" value={filter} onChange={setFilter} options={[
          {value: 'all', label: `Tất cả · ${count('all')}`}, {value: 'doing', label: `Đang làm · ${count('doing')}`},
          {value: 'approved', label: `Đã duyệt · ${count('approved')}`}, {value: 'new', label: `Chưa render · ${count('new')}`}]} />
      </div>
      <div className={s.grid}>
        {shown.map((p) => <Card key={p.slug} p={p} />)}
        <button type="button" className={s.new} onClick={openNew}>
          <Plus size={28} aria-hidden /><b>Tạo dự án mới</b><span>Bắt đầu từ ý tưởng mới</span>
        </button>
      </div>
      {shown.length === 0 && <p className={s.sub}>Không có dự án khớp bộ lọc.</p>}
    </>
  );

  return (
    <>
      <PageHeader title="Dự án" subtitle="Tìm video đang làm và xem các phiên bản đã xuất."
        actions={<><Input className={s.search} type="search" aria-label="Tìm dự án" placeholder="Tìm dự án…" value={q} onChange={(e) => setQ(e.target.value)} />{newBtn}</>} />
      {body}
      <NewDialog key={gen} open={open} onOpenChange={setOpen} />
    </>
  );
}
