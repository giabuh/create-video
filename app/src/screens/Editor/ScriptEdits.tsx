import {useEffect, useState} from 'react';
import {Check, Pencil, Sparkles, ArrowUpRight} from 'lucide-react';
import {Button, Dialog, Textarea, toast} from '../../ui/index.ts';
import {useScript, useScriptAction, type ScriptAction} from '../../api/script.ts';
import {useChatBusy} from '../../api/chat.ts';
import {useEditor} from './EditorContext.tsx';
import {useFeedback} from './Feedback.tsx';
import s from './Workspace.module.css';

type Edit = Extract<ScriptAction, {action: 'edit'}>;
type Props = {target: Edit['target']; item: string; label: string};
export function ScriptEdits({target, item, label}: Props) {
  const {slug} = useEditor();
  const {data} = useScript(slug);
  const {state, save, send, open} = useFeedback();
  const act = useScriptAction(slug);
  const busy = useChatBusy(slug);
  const beat = target === 'beats';
  const row = beat ? data?.script?.beats?.find((b) => b.id === item) : data?.script?.directions?.find((d) => d.id === item);
  const fields: [Edit['field'], string][] = beat
    ? [
        ['text', 'Lời thoại'],
        ['visual', 'Hình ảnh'],
        ['onScreen', 'Chữ trên màn hình'],
      ]
    : [
        ['hook', 'Câu mở đầu'],
        ['premise', 'Ý chính'],
      ];
  const get = (field: Edit['field']) => String(row?.[field as keyof typeof row] ?? '');
  const original = get(fields[0][0]);
  type Draft = {field: Edit['field']; base: string; value: string};
  const key = 'studio-line-' + slug + '-' + target + '-' + item;
  const [edit, setEdit] = useState<Draft>();
  const [draft, keep] = useState<Draft | undefined>(() => {
    try {
      return JSON.parse(sessionStorage.getItem(key) ?? 'null') ?? undefined;
    } catch {
      return undefined;
    }
  });
  function remember(value?: Draft) {
    keep(value);
    try {
      if (value) sessionStorage.setItem(key, JSON.stringify(value));
      else sessionStorage.removeItem(key);
    } catch {
      /* Memory only. */
    }
  }
  useEffect(() => {
    if (edit) remember(edit.value === edit.base ? undefined : edit);
  }, [edit]);
  const proposal = state.proposals.find((p) => p.target === target && p.item === item);
  const stale = proposal && proposal.original !== original;
  function select(field: Edit['field']) {
    setEdit({field, base: get(field), value: get(field)});
  }
  function commit(field: Edit['field'], value: string) {
    if (!data?.rev || !row) return;
    act.mutate(
      {action: 'edit', target, id: item, field, value, rev: data.rev},
      {
        onError: (e) => toast({title: 'Chưa thể lưu', description: e.message, tone: 'error'}),
        onSuccess: () => {
          setEdit(undefined);
          remember();
          if (proposal && field === fields[0][0]) void save({action: 'dismiss', id: proposal.id}).catch(() => {});
          void send(
            'Đã tự sửa ' +
              label +
              ' (' +
              item +
              ', ' +
              field +
              ') trong kịch bản. Nội dung đã lưu. ' +
              (beat
                ? 'Giữ nguyên phần tôi sửa, kiểm tra và nộp lại kịch bản để tôi duyệt.'
                : 'Giữ nguyên thay đổi, chờ tôi chọn hướng.'),
          );
        },
      },
    );
  }
  if (!row) return null;
  const request = () =>
    open({
      label,
      beat: beat ? item : undefined,
      context: (beat ? 'Câu' : 'Hướng') + ' ' + item + ' · ' + original,
      initial: 'Đề xuất 2 cách viết lại. Giữ nguyên bản gốc để tôi so sánh. ',
    });
  const changed = edit && edit.base !== get(edit.field);
  return (
    <>
      <div className={s.actions}>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => (draft ? setEdit(draft) : select(fields[0][0]))}
          icon={<Pencil size={15} />}
        >
          {draft ? 'Tiếp tục sửa' : 'Tự sửa'}
        </Button>
        <Button size="sm" variant="ghost" className={s.accent} icon={<Sparkles size={15} />} onClick={request}>
          Nhờ AI sửa
        </Button>
      </div>
      {proposal && (
        <div className={s.proposal}>
          <b>Đề xuất của {proposal.engine === 'claude' ? 'Claude' : 'Codex'}</b>
          {proposal.reason && <p>{proposal.reason}</p>}
          {stale && <p role="alert">Nội dung gốc đã thay đổi. Hãy yêu cầu phương án mới.</p>}
          {proposal.options.map((v) => (
            <div key={v} className={s.option}>
              <span>{v}</span>
              <Button
                size="sm"
                disabled={!!busy || stale || act.isPending}
                icon={<Check size={15} />}
                onClick={() => commit(fields[0][0], v)}
              >
                Chấp nhận
              </Button>
            </div>
          ))}
          <div className={s.actions}>
            <Button size="sm" variant="ghost" onClick={request}>
              Viết lại
            </Button>
            <Button size="sm" variant="ghost" onClick={() => void save({action: 'dismiss', id: proposal.id}).catch(() => {})}>
              Giữ bản cũ
            </Button>
          </div>
        </div>
      )}
      <Dialog
        open={!!edit}
        onOpenChange={(v) => {
          if (!v) setEdit(undefined);
        }}
        title={'Chỉnh sửa · ' + label}
        footer={
          <Button
            loading={act.isPending}
            disabled={!edit?.value.trim() || !!busy || edit.value.trim() === get(edit.field) || changed}
            variant="primary"
            onClick={() => edit && commit(edit.field, edit.value)}
          >
            Lưu thay đổi
          </Button>
        }
      >
        {edit && (
          <>
            <div className={s.actions}>
              {fields.map(([f, l]) => (
                <Button
                  key={f}
                  size="sm"
                  disabled={edit.value !== edit.base && f !== edit.field}
                  variant={f === edit.field ? 'primary' : 'secondary'}
                  onClick={() => select(f)}
                >
                  {l}
                </Button>
              ))}
            </div>
            <Textarea
              aria-label="Nội dung chỉnh sửa"
              rows={5}
              maxLength={8000}
              autoFocus
              value={edit.value}
              onChange={(e) => setEdit({...edit, value: e.target.value})}
            />
            {changed && (
              <div role="alert">
                <b>Phiên bản mới trong dự án</b>
                <p>{get(edit.field)}</p>
                <Button onClick={() => setEdit({...edit, base: get(edit.field)})}>Tiếp tục với bản của tôi</Button>
                <Button onClick={() => select(edit.field)}>Dùng bản mới</Button>
              </div>
            )}
            {draft && (
              <Button
                onClick={() => {
                  remember();
                  setEdit(undefined);
                }}
              >
                Bỏ bản sửa nháp
              </Button>
            )}
            {busy && <p>Giữ nội dung ở đây trong khi trợ lý đang làm việc. Bạn có thể lưu sau khi đối chiếu bản mới.</p>}
            {beat && <p>Sau khi lưu, trợ lý sẽ kiểm tra lại kịch bản để bạn duyệt.</p>}
          </>
        )}
      </Dialog>
    </>
  );
}

export function IdeaBrief() {
  const {slug} = useEditor();
  const {send} = useFeedback();
  const [value, write] = useState(() => sessionStorage.getItem('studio-idea-' + slug) ?? '');
  const busy = !!useChatBusy(slug);
  const [submitting, setSubmitting] = useState(false);
  return (
    <section className={s.panel}>
      <h3>Bạn muốn làm video gì?</h3>
      <Textarea
        aria-label="Ý tưởng video"
        placeholder="Mô tả người xem, nội dung và điều bạn muốn họ nhớ…"
        rows={4}
        value={value}
        onChange={(e) => write(e.target.value)}
      />
      <Button
        variant="primary"
        icon={<ArrowUpRight size={17} />}
        disabled={!value.trim() || busy || submitting}
        onClick={async () => {
          setSubmitting(true);
          await send('/make-reel ' + value.trim());
          setSubmitting(false);
          write('');
        }}
      >
        Đề xuất hướng kể chuyện
      </Button>
    </section>
  );
}

export function SelectableLine({text, id, className}: {text: string; id: string; className: string}) {
  const [selection, set] = useState('');
  const {open} = useFeedback();
  useEffect(() => {
    const reset = () => {
      if (!document.getSelection()?.toString()) set('');
    };
    document.addEventListener('selectionchange', reset);
    return () => document.removeEventListener('selectionchange', reset);
  }, []);
  return (
    <div>
      <p
        className={className}
        onPointerUp={(e) => {
          const selected = document.getSelection();
          if (
            selected?.anchorNode &&
            selected.focusNode &&
            e.currentTarget.contains(selected.anchorNode) &&
            e.currentTarget.contains(selected.focusNode)
          )
            set(selected.toString().trim());
        }}
      >
        {text}
      </p>
      {selection && (
        <div className={s.actions} onMouseDown={(e) => e.preventDefault()}>
          {['Rút gọn', 'Tự nhiên hơn', 'Thuyết phục hơn', 'Góp ý đoạn này'].map((v, i) => (
            <Button
              size="sm"
              key={v}
              onClick={() =>
                open({
                  label: 'Đoạn đã chọn',
                  beat: id,
                  context: '“' + selection + '” trong câu “' + text + '”',
                  initial: i === 3 ? '' : 'Đề xuất viết lại đoạn đã chọn · ' + v,
                })
              }
            >
              {v}
            </Button>
          ))}
        </div>
      )}
    </div>
  );
}
