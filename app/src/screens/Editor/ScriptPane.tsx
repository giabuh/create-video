import {memo, useId, useLayoutEffect, useRef, useState} from 'react';
import {copyText} from '../../shell/clipboard.ts';
import {BookOpen, Captions, Check, ChevronDown, Clock3, Copy, ExternalLink, Image, ListOrdered, MessageSquarePlus, Quote} from 'lucide-react';
import {useChatBusy} from '../../api/chat.ts';
import {useFeedback} from './Feedback.tsx';
import {IdeaBrief, ScriptEdits, SelectableLine} from './ScriptEdits.tsx';
import {FramePreference} from './MediaStage.tsx';
import {DirectionArt, DirectionTools} from './DirectionTools.tsx';
import {useScript, useScriptAction, type ScriptAction} from '../../api/script.ts';
import {Button, Chip, ErrorState, IconButton, Popover, Skeleton, toast} from '../../ui/index.ts';
import type {ScriptBeat, ScriptClaim, ScriptFinding, SourceInfo} from '../../../shared/types.ts';
import {APPROVE_MESSAGE, STATUS_TEXT, beatSources, canApprove, chipTitle, chooseMessage, findingsFor, safeLink, scriptSources, searchable} from './scriptView.ts';
import ideaTypes from '../../../../studio/src/scenes/idea-types.json';
import s from './ScriptPane.module.css';

const IDEA_TITLES = new Map((ideaTypes as {id: string; title: string}[]).map(t => [t.id, t.title]));

const BRIEF_ROWS: [key: 'audience' | 'need' | 'promise' | 'action', label: string][] = [
  ['audience', 'Người xem'], ['need', 'Điều họ đang gặp'], ['promise', 'Lời hứa'], ['action', 'Hành động cuối video'],
];
const KIND: Record<string, string> = {ad: 'Quảng cáo', intro: 'Giới thiệu khóa học', knowledge: 'Chia sẻ kiến thức'};
const FORM: Record<string, string> = {short: 'bản ngắn', long: 'bản dài'};
const seconds = new Intl.NumberFormat('vi-VN', {maximumFractionDigits: 1});
const secs = (n: number) => `${seconds.format(n)} giây`;

function Findings({errors, warnings}: {errors: ScriptFinding[]; warnings: ScriptFinding[]}): React.JSX.Element | null {
  if (errors.length + warnings.length === 0) return null;
  return (
    <ul className={s.findings}>
      {errors.map((f, i) => <li key={`e${i}`} className={s.error}><b>Lỗi:</b> {f.message}</li>)}
      {warnings.map((f, i) => <li key={`w${i}`} className={s.warning}><b>Lưu ý:</b> {f.message}</li>)}
    </ul>
  );
}

const number = (i: number) => String(i + 1).padStart(2, '0');

const LABELS = {advice: 'Lời khuyên', bridge: 'Câu dẫn'} as const;
const SUPPLIED: Record<SourceInfo['addedBy'], string> = {creator: 'Bạn cung cấp', assistant: 'Trợ lý tìm'};
/** "2026-12-14" -> "14/12/2026"; anything else as written. */
const day = (iso: string | null | undefined) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso ?? '');
  return m ? `${m[3]}/${m[2]}/${m[1]}` : iso ?? '';
};
const fullTitle = (title: string | null | undefined, id: string) => (title ?? '').trim() || id;

function SourceChip({claim, source}: {claim: ScriptClaim; source: SourceInfo | null}): React.JSX.Element {
  const [noPreview, setNoPreview] = useState(false);
  const title = fullTitle(source?.title, claim.source);
  const link = safeLink(source?.url);
  const byline = [source?.publisher?.trim(), source?.retrieved && `lấy ngày ${day(source.retrieved)}`].filter(Boolean).join(' · ');
  return (
    <Popover trigger={
      <button type="button" className={s.sourceChip} title={title} aria-label={`Nguồn: ${title}`}>
        <Quote size={13} aria-hidden />{chipTitle(source?.title, claim.source)}
      </button>}>
      <div className={s.sourceCard}>
        {source && !noPreview && (
          <img className={s.preview} src={`/api/library/sources/${encodeURIComponent(claim.source)}/preview`} alt=""
            loading="lazy" onError={() => setNoPreview(true)} />
        )}
        <div>
          <p className={s.sourceName}>{title}</p>
          {byline && <p className={s.meta}>{byline}</p>}
        </div>
        <blockquote className={s.quote}>“{claim.quote}”{typeof claim.where === 'string' && claim.where && <cite>{claim.where}</cite>}</blockquote>
        <p className={s.claim}><b>Nhận định</b>{claim.text}</p>
        {link && <a className={s.original} href={link} target="_blank" rel="noopener noreferrer">Mở bản gốc<ExternalLink size={14} aria-hidden /></a>}
      </div>
    </Popover>
  );
}

function BeatSources({claims, label}: ReturnType<typeof beatSources>): React.JSX.Element | null {
  if (!claims.length && !label) return null;
  return (
    <ul className={s.sources} aria-label="Nguồn của câu này">
      {claims.map(({claim, source}) => <li key={claim.id}><SourceChip claim={claim} source={source} /></li>)}
      {label && <li><span className={s.sourceLabel}>{LABELS[label]}</span></li>}
    </ul>
  );
}

function SourceList({list}: {list: ReturnType<typeof scriptSources>}): React.JSX.Element | null {
  const heading = useId();
  if (!list.length) return null;
  return (
    <section className={s.sourceList} aria-labelledby={heading}>
      <h3 className={s.h} id={heading}>Nguồn đã dùng</h3>
      <ul>
        {list.map(src => {
          const title = fullTitle(src.title, src.id);
          const link = safeLink(src.url);
          const by = SUPPLIED[src.addedBy];
          const meta = [src.publisher?.trim(), by].filter(Boolean).join(' · ');
          return (
            <li key={src.id}>
              <div>
                {link ? <a href={link} target="_blank" rel="noopener noreferrer">{title}</a> : <b>{title}</b>}
                {meta && <span className={s.meta}>{meta}</span>}
              </div>
              <span className={s.cites}>{src.claims ? `${src.claims} câu trích dẫn` : 'Chưa câu nào trích'}</span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function ScriptOutline({beats, role, selected, onJump}: {
  beats: ScriptBeat[]; role(key: string): string; selected: string; onJump(i: number): void;
}) {
  const [outline, setOutline] = useState(false);
  const [query, setQuery] = useState('');
  const term = searchable(query.trim());
  const matches = outline ? beats.flatMap((beat, i) => {
    const idea = beat.idea ? IDEA_TITLES.get(beat.idea) : undefined;
    const title = `${number(i)} · ${role(beat.role)}${idea ? ` · ${idea}` : ''}`;
    const line = [beat.text, beat.onScreen, beat.visual, beat.section].find(text => text && searchable(text).includes(term));
    if (!line && !searchable(title).includes(term)) return [];
    return [{beat, i, title, preview: line ?? beat.text}];
  }) : [];
  const jump = (i: number) => {
    setOutline(false);
    onJump(i);
  };
  return (
    <Popover open={outline} onOpenChange={open => { setQuery(''); setOutline(open); }}
      trigger={<Button size="sm" variant="ghost" icon={<ListOrdered size={17} aria-hidden />}>
        Mục lục<span className={s.count}>{beats.length} câu</span><ChevronDown size={14} aria-hidden />
      </Button>}>
      <div className={s.outline}>
        <input type="search" aria-label="Tìm câu" placeholder="Tìm câu, nội dung hoặc hình ảnh" value={query}
          onChange={e => setQuery(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter' && matches.length && !e.nativeEvent.isComposing) jump(matches[0].i); }} />
        <div className={s.results}>
          {matches.map(({beat, i, title, preview}) => (
            <button type="button" key={beat.id} aria-current={selected === beat.id || undefined} onClick={() => jump(i)}>
              <b>{title}</b>
              <span>{preview}</span>
            </button>
          ))}
          {!matches.length && <p role="status">Không tìm thấy câu phù hợp.</p>}
        </div>
      </div>
    </Popover>
  );
}

export const ScriptPane = memo(function ScriptPane({slug, line, idea, navigate}: {slug: string; line?: {id: string}; idea:boolean; navigate(n:number):void}): React.JSX.Element {
  const feedback=useFeedback();
  const unsent=new Set(feedback.notes.filter(n=>!n.sent).map(n=>n.beat));
  const [reading, setReading] = useState(false);
  const [selected, setSelected] = useState('');
  const rows = useRef<HTMLOListElement>(null);
  const scroll = useRef<HTMLDivElement>(null);
  const anchor = useRef<{row: Element; top: number} | null>(null);

  // Keep the first visible sentence in place when the notes change the row heights.
  const toggleReading = () => {
    const top = scroll.current?.getBoundingClientRect().top ?? 0;
    const row = Array.from(rows.current?.children ?? []).find(el => el.getBoundingClientRect().bottom > top + 16);
    if (row) anchor.current = {row, top: row.getBoundingClientRect().top};
    setReading(!reading);
  };
  useLayoutEffect(() => {
    if (scroll.current && anchor.current) {
      const {row, top} = anchor.current;
      scroll.current.scrollTop += row.getBoundingClientRect().top - top;
      anchor.current = null;
    }
  }, [reading]);
  const busy = !!useChatBusy(slug);
  const q = useScript(slug);
  const act = useScriptAction(slug);
  useLayoutEffect(() => {
    if (!line) return;
    const i = q.data?.script?.beats?.findIndex(b => b.id === line.id) ?? -1;
    if (i < 0) return;
    setSelected(line.id);
    const frame = requestAnimationFrame(() => rows.current?.children[i]?.scrollIntoView({block: 'center'}));
    return () => cancelAnimationFrame(frame);
  }, [line]);
  if (q.isError) return <ErrorState title="Không tải được kịch bản" error={q.error} onRetry={() => void q.refetch()} />;
  if (!q.data) return <Skeleton width="100%" height="100%" radius={18} />;
  const p = q.data;
  if (!p.script) {
    return (
      <section className={s.pane} aria-label="Kịch bản">
        <p role="alert" className={s.error}>{p.broken ?? 'Dự án này chưa có kịch bản.'}</p>
        <p>Nhờ AI sửa file kịch bản trong khung chat.</p>
      </section>
    );
  }
  const {script, check, titles} = p;
  const sources = p.sources ?? {};
  const run = (v: ScriptAction, message: string) => act.mutate(v, {
    onSuccess: () => {
      navigate(v.action==='choose'?2:3);
      void feedback.send(message);
    },
    onError: (e) => toast({title: e.status === 409 ? 'Kịch bản vừa thay đổi' : 'Không thực hiện được', description: e.message, tone: 'error'}),
  });
  const brief = script.brief ?? {};
  const directions = script.directions ?? [];
  const beats = script.beats ?? [];
  const choosing = script.status === 'directions';
  const active = idea ? 'info' : 'lines';
  const fwTitle = (id: string | null | undefined) => (id ? titles.frameworks[id] ?? id : '');
  const role = (key: string) => titles.roles[key] ?? key;
  const jump = (i: number) => {
    setSelected(beats[i].id);
    requestAnimationFrame(() => rows.current?.children[i]?.scrollIntoView({
      block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    }));
  };
  const copy = async () => {
    try {
      await copyText(beats.map(b => b.text).join('\n\n'));
      toast({title: 'Đã sao chép toàn bộ lời đọc', tone: 'success'});
    } catch {
      toast({title: 'Không sao chép được. Hãy kiểm tra quyền truy cập bộ nhớ tạm.', tone: 'error'});
    }
  };
  const throughline = script.throughline && (
    <p className={s.through}><b>Mạch hình</b> {script.throughline}</p>
  );
  const panel = active === 'info' && (<>
      {script.status==='brief'&&<IdeaBrief/>}
      {directions.length > 0 && (
        <section className={s.block} aria-label="Các hướng">
          <p className={s.lead}>{choosing ? 'Cùng một chủ đề, nhiều cách mở đầu. Bạn muốn bắt đầu từ đâu?' : 'Các hướng đã đề xuất'}</p>
          <ul className={s.directions}>
            {directions.map((d, i) => {
              const chosen = script.chosen === d.id;
              const recommended = choosing && feedback.state.recommended === d.id;
              const pending = act.isPending && act.variables?.action === 'choose' && act.variables.id === d.id;
              return (
                <li key={d.id} className={s.direction} data-chosen={chosen || undefined} data-best={recommended||undefined}>
                  <DirectionArt framework={d.framework}/>
                  <div className={s.strategy}>
                    <span>{number(i)}</span>
                    {d.framework === 'free' && typeof d.title === 'string' && d.title.trim() ? d.title : fwTitle(d.framework)}
                    {chosen && <Check size={17} aria-hidden />}
                  </div>
                  <h4>{d.hook}</h4>
                  <p>{d.premise}</p>
                  {recommended && <p className={s.recommend}><strong>AI đề xuất</strong> {d.why}</p>}
                  {!recommended && d.why&&<details className={s.reason}><summary>Vì sao chọn hướng này?</summary>{d.why}</details>}
                  {choosing ? <>
                    <ScriptEdits target="directions" item={d.id} label={'Hướng '+number(i)}/>
                    <div className={s.pick}><Button disabled={busy || !p.rev || act.isPending} variant={recommended?'primary':'secondary'} aria-label={`Chọn hướng ${d.id}`} loading={pending}
                      onClick={() => p.rev && run({action: 'choose', id: d.id, rev: p.rev}, chooseMessage(d))}>Chọn hướng {number(i)}</Button>
                      <IconButton label={'Góp ý hướng '+number(i)} icon={<MessageSquarePlus size={17}/>} onClick={()=>feedback.open({label:'Hướng '+number(i),context:d.id+' · '+d.hook})}/></div>
                  </> : chosen ? (
                    <span className={s.chosen}><Check size={17} aria-hidden />Đã chọn</span>
                  ) : (
                    <Button variant="ghost" size="sm" icon={<MessageSquarePlus size={16} aria-hidden />}
                      aria-label={`Đề nghị đổi hướng · ${number(i)}`}
                      onClick={() => feedback.open({label:'Đổi hướng',initial:`Tôi muốn đổi sang hướng ${d.id} “${d.hook}”. `})}>Đề nghị đổi hướng</Button>
                  )}
                </li>
              );
            })}
          </ul>
          {choosing && <DirectionTools directions={directions}/>}
        </section>
      )}
      {(Object.keys(brief).length > 0 || script.kind ? (
        <section className={s.block} aria-label="Brief">
          <h3 className={s.h}>Thông tin kịch bản</h3>
          <dl className={s.brief}>
            {script.kind && <div><dt>Thể loại</dt><dd>{KIND[script.kind]}{script.form ? `, ${FORM[script.form]}` : ''}</dd></div>}
            {brief.targetSeconds && <div><dt>Thời lượng mục tiêu</dt><dd>{secs(brief.targetSeconds)}</dd></div>}
            {brief.format && <div><dt>Định dạng</dt><dd>{brief.format}</dd></div>}
            {BRIEF_ROWS.map(([k, label]) => brief[k] ? <div key={k}><dt>{label}</dt><dd>{brief[k]}</dd></div> : null)}
            {brief.proof?.length ? <div><dt>Bằng chứng</dt><dd><ul>{brief.proof.map((proof, i) => <li key={i}>{proof}</li>)}</ul></dd></div> : null}
          </dl>
        </section>
      ) : <p className={s.meta}>AI đang hỏi và điền brief trong khung chat.</p>)}

      {!beats.length && throughline}
  </>);
  return (
    <section className={s.pane} aria-label="Kịch bản">
      <header className={s.head}>
        <h2>{idea?(choosing?'Chọn hướng kể chuyện':'Ý tưởng'):'Kịch bản'}</h2>
        <Chip tone={check?.approved ? 'success' : 'accent'}>{script.status==='approved'&&!check?.approved?'Cần duyệt lại':STATUS_TEXT[script.status]}</Chip>
        {check && beats.length > 0 && (
          <span className={s.duration}><Clock3 size={16} aria-hidden />
            <span>Ước tính <b>{secs(check.estimate.total)}</b></span>
            {brief.targetSeconds && <span>· Mục tiêu {secs(brief.targetSeconds)}</span>}
          </span>
        )}
      </header>
      {!idea&&beats.length>0 && (
        <div className={s.toolbar}>
          {active === 'lines' && (
            <div className={s.tools}>
              <ScriptOutline beats={beats} role={role} selected={selected} onJump={jump} />
              <Button variant="ghost" size="sm" className={s.read} icon={<BookOpen size={16} aria-hidden />}
                aria-pressed={reading} onClick={toggleReading}>Chỉ lời đọc</Button>
              <IconButton size="sm" label="Sao chép toàn bộ lời đọc" icon={<Copy size={16} />} onClick={copy} />
            </div>
          )}
        </div>
      )}
      {active !== 'lines' && (
        <div className={s.scroll} key={active}>
          {!beats.length && <Findings {...findingsFor(check, null)} />}
          {panel}
        </div>
      )}
      <div className={s.scroll} ref={scroll} hidden={active !== 'lines'}>
        {!beats.length&&<div className={s.block}><p>{choosing?'Chọn một hướng ở bước Ý tưởng để viết kịch bản.':busy?'Trợ lý đang chuẩn bị kịch bản…':'Chưa có lời thoại.'}</p>
          <Button onClick={()=>navigate(1)}>Xem ý tưởng</Button></div>}
        <Findings {...findingsFor(check, null)} />
        {!reading && throughline}
        {beats.length > 0 && (
          <ol ref={rows} aria-label="Lời kịch bản" className={s.beats} data-reading={reading || undefined}>
            {beats.map((b, i) => (
              <li key={b.id} className={s.beat} data-selected={selected === b.id || undefined}>
                {b.section && b.section !== beats[i - 1]?.section && <h3 className={s.section}>{b.section}</h3>}
                <div className={s.beatHead}>
                  <span className={s.index}>{number(i)}</span>
                  <b>{role(b.role)}</b>
                  {unsent.has(b.id)&&<span className={s.meta}>· Đã gom góp ý</span>}
                  {check?.estimate.beats[b.id] !== undefined && <span className={s.meta}>{secs(check.estimate.beats[b.id])}</span>}
                  <Button variant="ghost" size="sm" icon={<MessageSquarePlus size={16} aria-hidden />}
                    aria-label="Góp ý câu này" onClick={() => { setSelected(b.id); feedback.open({label:'Câu '+number(i),beat:b.id,context:b.text}); }}>Góp ý</Button>
                </div>
                <div className={s.body}>
                  <SelectableLine className={s.text} text={b.text} id={b.id}/>
                  {!reading && (b.onScreen || b.visual) && (
                    <dl className={s.notes}>
                      {b.onScreen && <div><dt><Captions size={17} aria-hidden />Chữ trên màn hình</dt><dd>{b.onScreen}</dd></div>}
                      {b.visual && <div><dt><Image size={16} aria-hidden />Hình ảnh</dt><dd>{b.visual}</dd></div>}
                    </dl>
                  )}
                </div>
                {!reading && <BeatSources {...beatSources(script, sources, b.id)} />}
                {!reading&&<ScriptEdits target="beats" item={b.id} label={'Câu '+number(i)}/>}
                <Findings {...findingsFor(check, b.id)} />
              </li>
            ))}
          </ol>
        )}
        {!reading && <SourceList list={scriptSources(script, sources)} />}
      </div>

      {script.status === 'review' && active === 'lines' && (
        <footer className={s.foot}>
          <FramePreference/>
          {(busy||!canApprove(p))&&<span className={s.meta}>{busy?'Chờ trợ lý hoàn tất để duyệt.':'Cần sửa lỗi trước khi duyệt.'}</span>}
          <Button variant="primary" icon={<Check size={17} aria-hidden />} disabled={busy || !canApprove(p) || !p.rev} loading={act.isPending}
            onClick={() => p.rev && run({action: 'approve', rev: p.rev}, APPROVE_MESSAGE)}>Duyệt kịch bản</Button>
        </footer>
      )}
    </section>
  );
});
