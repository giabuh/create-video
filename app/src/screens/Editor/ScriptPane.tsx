import {useChatBusy} from '../../api/chat.ts';
import {Check, MessageSquarePlus} from 'lucide-react';
import {insertChatText, sendChatText} from '../../api/chat.ts';
import {useScript, useScriptAction, type ScriptAction} from '../../api/script.ts';
import {Button, Chip, ErrorState, Skeleton, toast} from '../../ui/index.ts';
import type {ScriptFinding} from '../../../shared/types.ts';
import {useEditor} from './EditorContext.tsx';
import {APPROVE_MESSAGE, STATUS_TEXT, canApprove, chooseMessage, findingsFor, scriptTag} from './scriptView.ts';
import s from './ScriptPane.module.css';

const BRIEF_ROWS: [key: 'audience' | 'need' | 'promise' | 'action', label: string][] = [
  ['audience', 'Người xem'], ['need', 'Điều họ đang gặp'], ['promise', 'Lời hứa'], ['action', 'Hành động cuối video'],
];
const KIND: Record<string, string> = {ad: 'Quảng cáo', intro: 'Giới thiệu khóa học', knowledge: 'Chia sẻ kiến thức'};
const FORM: Record<string, string> = {short: 'bản ngắn', long: 'bản dài'};
const secs = (n: number) => `${Math.round(n * 10) / 10} giây`;

function Findings({errors, warnings}: {errors: ScriptFinding[]; warnings: ScriptFinding[]}): React.JSX.Element | null {
  if (errors.length + warnings.length === 0) return null;
  return (
    <ul className={s.findings}>
      {errors.map((f, i) => <li key={`e${i}`} className={s.error}><b>Lỗi:</b> {f.message}</li>)}
      {warnings.map((f, i) => <li key={`w${i}`} className={s.warning}><b>Lưu ý:</b> {f.message}</li>)}
    </ul>
  );
}

/** The script of this video: brief, directions to pick from, beats to approve. Reads only; every edit goes through the chat. */
export function ScriptPane(): React.JSX.Element {
  const {slug} = useEditor();
  const busy=!!useChatBusy(slug);
  const q = useScript(slug);
  const act = useScriptAction(slug);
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
  const run = (v: ScriptAction, message: string) => act.mutate(v, {
    onSuccess: () => sendChatText(message), // saved first; the message tells the agent to continue
    onError: (e) => toast({title: e.status === 409 ? 'Kịch bản vừa thay đổi' : 'Không thực hiện được', description: e.message, tone: 'error'}),
  });
  const brief = script.brief ?? {};
  const directions = script.directions ?? [];
  const beats = script.beats ?? [];
  const choosing = script.status === 'directions';
  const fwTitle = (id: string | null | undefined) => (id ? titles.frameworks[id] ?? id : '');
  return (
    <section className={s.pane} aria-label="Kịch bản">
      <header className={s.head}>
        <h2 className={s.title}>Kịch bản</h2>
        <Chip>{STATUS_TEXT[script.status]}</Chip>
        {script.kind && <span className={s.meta}>{KIND[script.kind]}{script.form ? `, ${FORM[script.form]}` : ''}</span>}
        {check && beats.length > 0 && (
          <span className={s.meta}>Ước lượng {secs(check.estimate.total)}{brief.targetSeconds ? ` / mục tiêu ${brief.targetSeconds} giây` : ''}</span>
        )}
      </header>
      <Findings {...findingsFor(check, null)} />

      {script.status !== 'brief' || brief.audience ? (
        <section className={s.block} aria-label="Brief">
          <h3 className={s.h}>Brief</h3>
          <dl className={s.brief}>
            {BRIEF_ROWS.map(([k, label]) => brief[k] ? <div key={k}><dt>{label}</dt><dd>{brief[k]}</dd></div> : null)}
            {brief.proof?.length ? <div><dt>Bằng chứng</dt><dd>{brief.proof.join(' · ')}</dd></div> : null}
          </dl>
        </section>
      ) : <p className={s.meta}>AI đang hỏi và điền brief trong khung chat.</p>}

      {directions.length > 0 && (
        <section className={s.block} aria-label="Các hướng">
          <h3 className={s.h}>{choosing ? 'Chọn một hướng' : 'Các hướng đã đề xuất'}</h3>
          <ul className={s.directions}>
            {directions.map((d) => (
              <li key={d.id} className={s.direction} data-chosen={script.chosen === d.id || undefined}>
                <div className={s.meta}>{d.id} · {fwTitle(d.framework)}</div>
                <p className={s.hook}>{d.hook}</p>
                <p>{d.premise}</p>
                {d.why && <p className={s.meta}>{d.why}</p>}
                {choosing && p.rev && (
                  <Button variant="primary" size="sm" disabled={busy} aria-label={`Chọn hướng ${d.id}`} loading={act.isPending}
                    onClick={() => run({action: 'choose', id: d.id, rev: p.rev!}, chooseMessage(d))}>Chọn</Button>
                )}
                {script.chosen === d.id && <span className={s.chosen}><Check size={14} aria-hidden /> Đã chọn</span>}
              </li>
            ))}
          </ul>
        </section>
      )}

      {beats.length > 0 && (
        <section className={s.block} aria-label="Lời kịch bản">
          <h3 className={s.h}>Lời kịch bản{script.framework ? ` · ${fwTitle(script.framework)}` : ''}</h3>
          {script.throughline && <p className={s.meta}><b>Mạch hình:</b> {script.throughline}</p>}
          <ol className={s.beats}>
            {beats.map((b, i) => (
              <li key={b.id} className={s.beat}>
                {b.section && b.section !== beats[i - 1]?.section && <h4 className={s.section}>{b.section}</h4>}
                <div className={s.beatHead}>
                  <span className={s.role}>{titles.roles[b.role] ?? b.role}</span>
                  {check?.estimate.beats[b.id] !== undefined && <span className={s.meta}>{secs(check.estimate.beats[b.id])}</span>}
                  <Button variant="ghost" size="sm" icon={<MessageSquarePlus size={14} aria-hidden />}
                    onClick={() => insertChatText(scriptTag(b.id))}>Góp ý câu này</Button>
                </div>
                <p className={s.text}>{b.text}</p>
                {b.onScreen && <p className={s.meta}><b>Chữ trên màn hình:</b> {b.onScreen}</p>}
                {b.visual && <p className={s.meta}><b>Hình:</b> {b.visual}</p>}
                <Findings {...findingsFor(check, b.id)} />
              </li>
            ))}
          </ol>
        </section>
      )}

      {script.status === 'review' && (
        <footer className={s.foot}>
          <Button variant="primary" disabled={busy||!canApprove(p) || !p.rev} loading={act.isPending}
            onClick={() => p.rev && run({action: 'approve', rev: p.rev}, APPROVE_MESSAGE)}>Duyệt kịch bản</Button>
          <span className={s.meta}>{busy?'Chờ trợ lý hoàn tất để duyệt.':canApprove(p) ? 'Muốn sửa gì, bấm "Góp ý câu này" rồi nói trong chat.' : 'Còn lỗi cần AI sửa trước khi duyệt.'}</span>
        </footer>
      )}
    </section>
  );
}
