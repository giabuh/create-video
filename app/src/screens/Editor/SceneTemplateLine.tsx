import {useEffect, useRef, useState} from 'react';
import {RotateCw} from 'lucide-react';
import type {SceneSpec} from '../../../shared/types.ts';
import {useSceneDecision, useSceneTemplates} from '../../api/hooks.ts';
import {Button, Chip, Input} from '../../ui/index.ts';
import {useFeedback} from './Feedback.tsx';
import {rejectRequest, rejectRequestStart, sceneTemplateOf} from './sceneTemplateUse.ts';
import s from './SceneTemplates.module.css';

/** "Mẫu cảnh: <name> · <layout>" for a scene built from a scene template, with "Loại mẫu này": the template is rejected
 *  in the library, then the assistant is asked to redo this scene. Shows nothing while the library is unknown.
 *  `onForm` hears when the reject form is about to open (true, before it takes any room) and when it closes or leaves the
 *  screen (false). */
export function SceneTemplateLine({scene, index, onForm}: {scene: SceneSpec; index: number; onForm?(open: boolean): void}): React.JSX.Element | null {
  const use = sceneTemplateOf(scene);
  const library = useSceneTemplates(!!use);
  const decision = useSceneDecision();
  const {notes, request, show} = useFeedback();
  const [asking, setAsking] = useState(false);
  const [reason, setReason] = useState('');
  const [failed, setFailed] = useState(false);
  const [sending, setSending] = useState(false);
  const t = use && library.data?.templates.find((x) => x.id === use.id);
  const formOpen = asking && !!t && t.status !== 'rejected';
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => { if (formOpen) formRef.current?.scrollIntoView?.({block: 'nearest'}); }, [formOpen]); // its buttons too, not only the focused field
  const onFormRef = useRef(onForm);
  onFormRef.current = onForm;
  useEffect(() => (formOpen ? () => onFormRef.current?.(false) : undefined), [formOpen]);
  if (!use || !t) return null;
  const layout = t.layouts.find((l) => l.id === use.layout)?.title;
  const start = rejectRequestStart(t.title);
  const asked = notes.filter((n) => n.scene === scene.id && n.text.startsWith(start));
  const waiting = asked.some((n) => !n.sent);
  const busy = decision.isPending || sending;
  const askRedo = (why: string) => {
    setSending(true);
    void request({label: `Cảnh ${index + 1} · Loại mẫu cảnh`, scene: scene.id}, rejectRequest(t.title, why)).finally(() => setSending(false));
  };
  const reject = () => {
    if (busy) return;
    setFailed(false);
    // chained on the promise, not on this component: the request is filed even if the line is gone when the reject returns
    decision.mutateAsync({id: t.id, action: 'reject', reason}).then(
      () => { setAsking(false); askRedo(reason); setReason(''); },
      () => setFailed(true), // the tool's own text stays in the server log
    );
  };
  return (
    <div className={s.line}>
      <p className={s.name}>
        <span>Mẫu cảnh: <b>{t.title}</b>{layout && ` · ${layout}`}</span>
        {t.status === 'pending' && <Chip tone="accent">Mẫu mới</Chip>}
        {t.status === 'rejected' && <Chip>Đã loại</Chip>}
      </p>
      {t.status === 'rejected' ? (
        waiting ? <span className={s.state}>Yêu cầu dựng lại cảnh đang chờ gửi. <Button size="sm" onClick={show}>Xem và gửi</Button></span>
          : asked.length ? <span className={s.state}>Đã nhờ trợ lý dựng lại cảnh này.</span>
          : <Button size="sm" loading={sending} loadingText="Đang gửi…" onClick={() => askRedo(t.reason)}>Nhờ trợ lý dựng lại cảnh</Button>
      ) : !asking && <Button size="sm" onClick={() => { onForm?.(true); setAsking(true); setFailed(false); }}>Loại mẫu này</Button>}
      {formOpen && (
        <form ref={formRef} className={s.form} onSubmit={(e) => { e.preventDefault(); reject(); }}>
          <p>Mẫu sẽ không được gợi ý cho video sau, và trợ lý dựng lại cảnh này bằng mẫu khác.</p>
          <label htmlFor="draft-reject-reason">Lý do loại (không bắt buộc)</label>
          <Input id="draft-reject-reason" autoFocus maxLength={200} placeholder="Ví dụ: chữ quá nhỏ, khó đọc" value={reason} onChange={(e) => setReason(e.target.value)} />
          {failed && (
            <div className={s.failed} role="alert">
              <span>Chưa loại được mẫu này. Hãy thử lại.</span>
              <Button size="sm" icon={<RotateCw size={15} aria-hidden />} onClick={reject}>Thử lại</Button>
            </div>
          )}
          <div className={s.buttons}>
            <Button type="submit" size="sm" variant="danger" loading={decision.isPending} loadingText="Đang loại…">Loại mẫu này</Button>
            <Button size="sm" variant="ghost" disabled={busy} onClick={() => setAsking(false)}>Thôi</Button>
          </div>
        </form>
      )}
    </div>
  );
}
