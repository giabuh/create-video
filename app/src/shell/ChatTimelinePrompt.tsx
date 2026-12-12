import {useState} from 'react';
import {MessageCircleQuestion, ShieldQuestion} from 'lucide-react';
import type {ChatAnswer, ChatEvent, ChatQuestion} from '../../shared/types.ts';
import {Button, Textarea} from '../ui/index.ts';
import s from './ChatTimeline.module.css';

type PromptProps = {
  request: Extract<ChatEvent, {kind: 'request'}>;
  active: boolean;
  answer?: ChatAnswer;
  onAnswer: (id: string, answer: ChatAnswer) => Promise<void>;
};

function Questions({questions, sending, send}: {questions: ChatQuestion[]; sending: boolean; send: (answer: ChatAnswer) => Promise<void>}) {
  const [complete, setComplete] = useState(false);

  function read(form: HTMLFormElement) {
    const data = new FormData(form);
    const entries = questions.map((q, i) => {
      const other = String(data.get('other-' + i) ?? '').trim();
      const values = other && !q.multiple ? [other] : [...data.getAll(String(i)).map(String), ...(other ? [other] : [])];
      return [q.id, q.options?.length ? values : values.map(v => v.trim()).filter(Boolean)] as const;
    });
    return entries.every(([, values]) => values.length) ? Object.fromEntries(entries) : null;
  }

  return (
    <form
      className={s.questions}
      onChange={e => setComplete(!!read(e.currentTarget))}
      onSubmit={e => {
        e.preventDefault();
        const answers = read(e.currentTarget);
        if (answers) void send({answers});
      }}
    >
      {questions.map((q, i) => (
        <fieldset key={q.id} disabled={sending}>
          <legend>{q.text}</legend>
          {q.options?.length ? (
            <>
              {q.multiple && <div className={s.notice}>Có thể chọn nhiều mục</div>}
              {q.options.map((option, k) => (
                <label key={k}>
                  <input type={q.multiple ? 'checkbox' : 'radio'} name={String(i)} value={option} />
                  <span>{option}</span>
                </label>
              ))}
              <Textarea
                name={'other-' + i}
                aria-label={'Ý kiến khác · ' + q.text}
                placeholder={q.multiple ? 'Thêm ý kiến khác…' : 'Hoặc nhập câu trả lời riêng…'}
                rows={1}
              />
            </>
          ) : (
            <Textarea name={String(i)} rows={2} aria-label={q.text} />
          )}
        </fieldset>
      ))}
      <div className={s.choices}>
        <Button size="sm" type="submit" variant="primary" disabled={!complete || sending}>
          Gửi câu trả lời
        </Button>
      </div>
    </form>
  );
}

export function ChatTimelinePrompt({request, active, answer, onAnswer}: PromptProps) {
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  async function send(value: ChatAnswer) {
    if (sending || !active || answer) return;
    setSending(true);
    setError('');
    try {
      // The resolved event is authoritative, even if the HTTP response arrives first.
      await onAnswer(request.id, value);
    } catch (err) {
      setSending(false);
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  const pending = active && !answer;
  const questions = request.questions;
  const Icon = questions?.length ? MessageCircleQuestion : ShieldQuestion;
  return (
    <section className={pending ? s.prompt : s.record}>
      <div className={s.title}>
        <Icon size={17} aria-hidden />
        {request.title}
      </div>
      {request.detail && <div className={s.detail}>{request.detail}</div>}
      {pending ? (
        <>
          {questions?.length ? (
            <Questions questions={questions} sending={sending} send={send} />
          ) : (
            <div className={s.choices}>
              <Button size="sm" disabled={sending} onClick={() => void send({allow: false})}>
                Từ chối
              </Button>
              <Button size="sm" variant="primary" disabled={sending} onClick={() => void send({allow: true})}>
                Cho phép
              </Button>
            </div>
          )}
          {sending && (
            <div role="status" className={s.notice}>
              Đang chờ xác nhận…
            </div>
          )}
          {error && (
            <div role="alert" className={s.error}>
              Không gửi được. {error}
            </div>
          )}
        </>
      ) : answer?.answers && questions?.length ? (
        questions.map(q => (
          <div key={q.id}>
            {q.text} <strong>{answer.answers?.[q.id]?.join(', ')}</strong>
          </div>
        ))
      ) : (
        <div>{answer?.allow == null ? 'Yêu cầu đã đóng' : answer.allow ? 'Đã cho phép' : 'Đã từ chối'}</div>
      )}
    </section>
  );
}
