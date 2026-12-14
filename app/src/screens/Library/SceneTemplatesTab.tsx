import {useEffect, useMemo, useState} from 'react';
import {Link} from 'react-router';
import {ArrowLeft, Check, Clapperboard, Film, RotateCcw, RotateCw, SearchX, X} from 'lucide-react';
import type {IdeaType, ScenePreview, SceneAction, SceneStatus, SceneTemplate, VideoStyleInfo} from '../../../shared/sceneTemplates.ts';
import {useSceneDecision, useSceneTemplates} from '../../api/hooks.ts';
import {Button, Chip, EmptyState, ErrorState, Input, Segmented, Select, Skeleton, toast, type Tone} from '../../ui/index.ts';
import s from './SceneTemplatesTab.module.css';

export type StatusFilter = 'all' | SceneStatus;
const STATUS: Record<SceneStatus, {label: string; tone: Tone; rank: number}> = {
  pending: {label: 'Chờ duyệt', tone: 'warning', rank: 0},
  accepted: {label: 'Đã duyệt', tone: 'success', rank: 1},
  rejected: {label: 'Đã loại', tone: 'neutral', rank: 2},
};
const ANY_IDEA = '*';
const NO_IDEAS: IdeaType[] = [];
const NEEDS: Record<string, string> = {footage: 'Cần hình quay', image: 'Cần ảnh'};
const FORMATS: Record<string, string> = {doc: 'dọc', ngang: 'ngang'};
const DONE: Record<SceneAction, string> = {accept: 'Đã duyệt mẫu', reject: 'Đã loại mẫu', restore: 'Đã khôi phục mẫu'};
const FAILED: Record<SceneAction, string> = {accept: 'Chưa duyệt được mẫu này.', reject: 'Chưa loại được mẫu này.', restore: 'Chưa khôi phục được mẫu này.'};

const plain = (v: string) => v.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replaceAll('đ', 'd');

/** Templates matching the search line and the idea type; the status filter is applied after, so its counts stay meaningful. */
export function matchScenes(list: SceneTemplate[], query: string, idea: string, ideaTypes: IdeaType[] = []): SceneTemplate[] {
  const terms = plain(query).split(/\s+/).filter(Boolean);
  const ideaTitle = new Map(ideaTypes.map((i) => [i.id, i.title]));
  return list.filter((t) => {
    if (idea !== ANY_IDEA && !t.ideaTypes.includes(idea)) return false;
    if (!terms.length) return true;
    const hay = plain([t.title, t.useWhen, ...t.ideaTypes.map((i) => ideaTitle.get(i) ?? ''), ...t.layouts.map((l) => l.title)].join(' '));
    return terms.every((w) => hay.includes(w));
  });
}
export function statusCounts(list: SceneTemplate[]): Record<StatusFilter, number> {
  const n = {all: list.length, pending: 0, accepted: 0, rejected: 0};
  for (const t of list) n[t.status]++;
  return n;
}
/** Pending first (they wait for a decision), then accepted, then rejected; by name inside each group. */
export const sortScenes = (list: SceneTemplate[]): SceneTemplate[] =>
  [...list].sort((a, b) => STATUS[a.status].rank - STATUS[b.status].rank || a.title.localeCompare(b.title, 'vi'));
/** The clip of one layout in one style; with no style list, any clip of that layout. */
export const pickPreview = (t: SceneTemplate, layout: string, style: string | null): ScenePreview | null =>
  t.previews.find((p) => p.layout === layout && (style === null || p.style === style)) ?? null;

function useMedia(query: string): boolean {
  const [on, setOn] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const m = window.matchMedia(query);
    const f = () => setOn(m.matches);
    f();
    m.addEventListener('change', f);
    return () => m.removeEventListener('change', f);
  }, [query]);
  return on;
}

function Choices({label, value, onChange, options}: {label: string; value: string; onChange(v: string): void; options: {id: string; title: string}[]}): React.JSX.Element {
  return (
    <div className={s.pick}>
      <span className={s.pickLabel}>{label}</span>
      <div className={s.choices} role="group" aria-label={label}>
        {options.map((o) => (
          <button key={o.id} type="button" className={s.choice} aria-pressed={o.id === value} onClick={() => onChange(o.id)}>{o.title}</button>
        ))}
      </div>
    </div>
  );
}

function Clip({clip, label, none}: {clip: ScenePreview | null; label: string; none: boolean}): React.JSX.Element {
  const still = useMedia('(prefers-reduced-motion: reduce)') || document.documentElement.dataset.motion === 'off';
  const [failed, setFailed] = useState<string | null>(null);
  const [flat, setFlat] = useState(false);
  if (!clip) {
    return (
      <div className={s.noclip} role="status">
        <Film size={26} aria-hidden />
        <strong>Chưa có clip xem thử</strong>
        <span>{none ? 'Clip của mẫu này sẽ hiện ở đây sau khi được dựng.' : 'Bố cục này chưa được dựng clip với phong cách đang chọn. Hãy thử lựa chọn khác.'}</span>
      </div>
    );
  }
  if (failed === clip.file) {
    return (
      <div className={s.noclip} role="status">
        <Film size={26} aria-hidden />
        <strong>Không tải được clip xem thử</strong>
        <span>Kiểm tra kết nối rồi tải lại.</span>
        <Button size="sm" icon={<RotateCw size={15} aria-hidden />} onClick={() => setFailed(null)}>Tải lại clip</Button>
      </div>
    );
  }
  // Muted loop: the creator judges the movement. With reduced motion the first frame waits for the play control.
  return (
    <video key={clip.file} className={flat ? s.flat : undefined} src={`/samples/${clip.file.split('/').map(encodeURIComponent).join('/')}`}
      muted loop playsInline controls autoPlay={!still} preload="metadata" aria-label={label}
      onLoadedMetadata={(e) => setFlat(e.currentTarget.videoWidth > e.currentTarget.videoHeight)} onError={() => setFailed(clip.file)} />
  );
}

type Decide = (id: string, action: SceneAction, reason?: string) => void;
type Pending = {id: string; action: SceneAction; reason?: string} | undefined;

function Actions({t, decide, busy, failed}: {t: SceneTemplate; decide: Decide; busy: Pending; failed: Pending}): React.JSX.Element {
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState('');
  const mine = busy?.id === t.id ? busy.action : null;
  const locked = !!busy;
  useEffect(() => { setRejecting(false); setReason(''); }, [t.status]);
  return (
    <div className={s.actions}>
      {failed?.id === t.id && (
        <div className={s.failed} role="alert">
          <span><strong>{FAILED[failed.action]}</strong> Hãy thử lại.</span>
          <Button size="sm" icon={<RotateCw size={15} aria-hidden />} onClick={() => decide(t.id, failed.action, failed.reason)}>Thử lại</Button>
        </div>
      )}
      {rejecting ? (
        <form className={s.reject} onSubmit={(e) => { e.preventDefault(); decide(t.id, 'reject', reason); }}>
          <label className={s.pickLabel} htmlFor="scene-reject-reason">Lý do loại (không bắt buộc)</label>
          <Input id="scene-reject-reason" autoFocus maxLength={200} placeholder="Ví dụ: chữ quá nhỏ, khó đọc" value={reason} onChange={(e) => setReason(e.target.value)} />
          <div className={s.buttons}>
            <Button type="submit" variant="danger" loading={mine === 'reject'} loadingText="Đang loại…" disabled={locked && !mine}>Loại mẫu này</Button>
            <Button variant="ghost" disabled={locked} onClick={() => setRejecting(false)}>Thôi</Button>
          </div>
        </form>
      ) : (
        <div className={s.buttons}>
          {t.status === 'pending' && (
            <Button variant="primary" icon={<Check size={16} aria-hidden />} loading={mine === 'accept'} loadingText="Đang duyệt…" disabled={locked && !mine} onClick={() => decide(t.id, 'accept')}>Duyệt</Button>
          )}
          {t.status !== 'rejected' && (
            <Button icon={<X size={16} aria-hidden />} disabled={locked} onClick={() => setRejecting(true)}>Loại</Button>
          )}
          {t.status === 'rejected' && (
            <Button icon={<RotateCcw size={16} aria-hidden />} loading={mine === 'restore'} loadingText="Đang khôi phục…" disabled={locked && !mine} onClick={() => decide(t.id, 'restore')}>Khôi phục</Button>
          )}
        </div>
      )}
    </div>
  );
}

const USED_MAX = 8;

function Detail({t, styles, ideaTypes, onBack, ...act}: {
  t: SceneTemplate; styles: VideoStyleInfo[]; ideaTypes: IdeaType[]; onBack?: () => void; decide: Decide; busy: Pending; failed: Pending;
}): React.JSX.Element {
  const [layout, setLayout] = useState(() => (t.layouts.find((l) => t.previews.some((p) => p.layout === l.id)) ?? t.layouts[0]).id);
  const [style, setStyle] = useState<string | null>(() => (styles.find((x) => t.previews.some((p) => p.layout === layout && p.style === x.id)) ?? styles[0])?.id ?? null);
  const layoutTitle = t.layouts.find((l) => l.id === layout)?.title ?? '';
  const facts = [
    t.ideaTypes.map((i) => ideaTypes.find((x) => x.id === i)?.title ?? i).join(', '),
    `${t.seconds[0]}–${t.seconds[1]} giây`,
    ...t.needs.flatMap((n) => NEEDS[n] ?? []),
    `Khổ ${t.formats.map((f) => FORMATS[f] ?? f).join(', ')}`,
  ].filter(Boolean);
  return (
    <aside className={s.detail} aria-label="Xem mẫu cảnh">
      {onBack && <Button className={s.back} variant="ghost" size="sm" autoFocus icon={<ArrowLeft size={16} aria-hidden />} onClick={onBack}>Danh sách mẫu</Button>}
      <div className={s.stage}>
        <Clip clip={pickPreview(t, layout, style)} none={t.previews.length === 0} label={`Xem thử: ${t.title}, ${layoutTitle}`} />
      </div>
      <div className={s.info}>
        <div className={s.head}>
          <Chip tone={STATUS[t.status].tone}>{STATUS[t.status].label}</Chip>
          <h3>{t.title}</h3>
          <div className={s.meta}>{facts.join(' · ')}</div>
        </div>
        {t.status === 'rejected' && t.reason && <p className={s.note}>Lý do loại: {t.reason}</p>}
        {t.status === 'pending' && t.origin !== 'seed' && <p className={s.note}>Mẫu mới, tạo cho video <Link to={`/p/${encodeURIComponent(t.origin)}`}>{t.origin}</Link>.</p>}
        {t.layouts.length > 1 && <Choices label="Bố cục" value={layout} onChange={setLayout} options={t.layouts} />}
        {styles.length > 1 && style !== null && <Choices label="Phong cách" value={style} onChange={setStyle} options={styles} />}
        <Actions t={t} {...act} />
        <section>
          <h4>Dùng khi nào</h4>
          <p>{t.useWhen}</p>
        </section>
        {t.avoidWhen && (
          <section>
            <h4>Không hợp khi</h4>
            <p>{t.avoidWhen}</p>
          </section>
        )}
        <section>
          <h4>Video đang dùng</h4>
          {t.usedBy.length === 0 ? <p className={s.meta}>Chưa có video nào dùng mẫu này.</p> : (
            <p className={s.used}>
              {t.usedBy.slice(0, USED_MAX).map((slug) => <Link key={slug} to={`/p/${encodeURIComponent(slug)}`}>{slug}</Link>)}
              {t.usedBy.length > USED_MAX && <span className={s.meta}>và {t.usedBy.length - USED_MAX} video khác</span>}
            </p>
          )}
        </section>
      </div>
    </aside>
  );
}

const initialStatus = (): StatusFilter => {
  const v = new URLSearchParams(window.location.search).get('status');
  return v === 'pending' || v === 'accepted' || v === 'rejected' ? v : 'all';
};

export function SceneTemplatesTab(): React.JSX.Element {
  const q = useSceneTemplates();
  const decision = useSceneDecision();
  const narrow = useMedia('(max-width: 780px)');
  const [query, setQuery] = useState('');
  const [idea, setIdea] = useState(ANY_IDEA);
  const [status, setStatus] = useState<StatusFilter>(initialStatus);
  const [id, setId] = useState('');
  const all = q.data?.templates;
  const ideaTypes = q.data?.ideaTypes ?? NO_IDEAS;
  const matched = useMemo(() => matchScenes(all ?? [], query, idea, ideaTypes), [all, query, idea, ideaTypes]);
  const counts = statusCounts(matched);
  const hits = useMemo(() => sortScenes(status === 'all' ? matched : matched.filter((t) => t.status === status)), [matched, status]);

  if (q.isError) return <ErrorState title="Không tải được thư viện mẫu cảnh" error="Thư viện đang gặp lỗi hoặc mất kết nối. Hãy thử lại sau ít phút." onRetry={() => void q.refetch()} />;
  if (!all) {
    return (
      <div className={s.wrap} aria-busy>
        <Skeleton height={44} radius={10} />
        <div className={s.split}>
          <div className={s.list}>{Array.from({length: 6}, (_, i) => <Skeleton key={i} height={62} radius={10} />)}</div>
          <Skeleton height={420} radius={14} />
        </div>
      </div>
    );
  }
  if (all.length === 0) {
    return <EmptyState icon={<Clapperboard size={28} />} title="Bộ mẫu cảnh đầu tiên đang được chuẩn bị"
      description="Khi có mẫu, bạn xem từng mẫu chuyển động ở đây rồi duyệt hoặc loại. Mẫu đã loại sẽ không được gợi ý cho video sau." />;
  }

  // The decided template stays open while the filter still shows it; under "Chờ duyệt" the next pending one takes its place.
  const decide: Decide = (tid, action, reason) => decision.mutate({id: tid, action, reason}, {
    onSuccess: (t) => { setId((cur) => cur || tid); toast({group: 'scene-decision', title: `${DONE[action]} “${t.title}”`, tone: 'success'}); },
  });
  // On a phone the list is the first view: nothing is open until a row is tapped.
  const chosen = hits.find((t) => t.id === id) ?? (narrow ? undefined : hits[0]);
  const reset = () => { setQuery(''); setIdea(ANY_IDEA); setStatus('all'); setId(''); };
  const usedIdeas = ideaTypes.filter((i) => all.some((t) => t.ideaTypes.includes(i.id)));
  const statusOptions = [
    {value: 'all' as StatusFilter, label: `Tất cả · ${counts.all}`},
    ...(['pending', 'accepted', 'rejected'] as const).map((v) => ({value: v as StatusFilter, label: `${STATUS[v].label} · ${counts[v]}`})),
  ];
  const detail = chosen && (
    <Detail key={chosen.id} t={chosen} styles={q.data?.styles ?? []} ideaTypes={ideaTypes} onBack={narrow ? () => setId('') : undefined} decide={decide}
      busy={decision.isPending ? decision.variables : undefined} failed={decision.isError ? decision.variables : undefined} />
  );
  if (narrow && detail) return <div className={s.wrap}>{detail}</div>;

  return (
    <div className={s.wrap}>
      <div className={s.filters}>
        <Input type="search" aria-label="Tìm mẫu cảnh" placeholder="Tìm theo tên hoặc cách dùng" value={query} onChange={(e) => setQuery(e.target.value)} />
        <Select aria-label="Loại ý" value={idea} onChange={setIdea} options={[{value: ANY_IDEA, label: 'Mọi loại ý'}, ...usedIdeas.map((i) => ({value: i.id, label: i.title}))]} />
        {/* four labelled counts do not fit a phone: there the same choices are a menu, so none hides off screen */}
        {narrow ? <Select<StatusFilter> aria-label="Trạng thái" value={status} onChange={setStatus} options={statusOptions} /> : (
          <div className={s.status}><Segmented<StatusFilter> aria-label="Trạng thái" value={status} onChange={setStatus} options={statusOptions} /></div>
        )}
      </div>
      {hits.length === 0 ? (
        <EmptyState icon={<SearchX size={26} />} title={matched.length === 0 ? 'Chưa tìm thấy mẫu cảnh phù hợp' : `Không có mẫu nào ${STATUS[status as SceneStatus].label.toLowerCase()}`}
          action={<Button onClick={reset}>Xóa bộ lọc</Button>} />
      ) : (
        <div className={s.split}>
          <div className={s.list}>
            {hits.map((t) => (
              <button key={t.id} type="button" className={s.row} aria-pressed={narrow ? undefined : chosen?.id === t.id} onClick={() => setId(t.id)}>
                <strong>{t.title}</strong>
                <Chip tone={STATUS[t.status].tone}>{STATUS[t.status].label}</Chip>
                <span className={s.rowMeta}>
                  {[t.ideaTypes.map((i) => ideaTypes.find((x) => x.id === i)?.title ?? i).join(', '), `${t.layouts.length} bố cục`, t.lastUsed ? `Dùng gần nhất: ${t.lastUsed}` : 'Chưa dùng'].filter(Boolean).join(' · ')}
                </span>
              </button>
            ))}
          </div>
          {detail}
        </div>
      )}
    </div>
  );
}
