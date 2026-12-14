import {createContext, useContext, useEffect, useMemo, useRef, useState} from 'react';
import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query';
import {ListPlus, Send, X, MessageSquareText, Check, MessageCircleQuestion, ChevronDown} from 'lucide-react';
import {
  emptyWorkspace,
  type ProjectNote,
  type NoteTarget,
  type Workspace,
  type WorkspaceCommand,
} from '../../../shared/workspace.ts';
import {api} from '../../api/client.ts';
import {qk, useLibrary, useVoices, useMusic, useSfx} from '../../api/hooks.ts';
import {useChat, useChatRuns} from '../../api/chat.ts';
import type {ProjectSender} from '../../shell/ChatBody.tsx';
import {MAX_CHAT_IMAGES} from '../../shell/chatImages.ts';
import {currentTurn} from '../../shell/chatView.ts';
import {scriptTag} from './scriptView.ts';
import {ChatTimelinePrompt} from '../../shell/ChatTimelinePrompt.tsx';
import {Button, IconButton, Dialog, Textarea, toast} from '../../ui/index.ts';
import s from './Workspace.module.css';

type Target = NoteTarget & {image?: File; initial?: string};
type Feedback = {
  open(t: Target): void;
  send(text: string): Promise<boolean>;
  /** Files a request on a scene or beat and sends it at once; false = it stays in the project's notes. */
  request(t: NoteTarget, text: string): Promise<boolean>;
  notes: ProjectNote[];
  pendingCount: number;
  state: Workspace;
  save(cmd: WorkspaceCommand): Promise<Workspace>;
  show(): void;
};
const Context = createContext<Feedback | null>(null);
export const useFeedback = () => useContext(Context)!;
const endpoint = (slug: string) => '/projects/' + encodeURIComponent(slug) + '/workspace';
const imageUrl = (slug: string, n: ProjectNote) => '/api' + endpoint(slug) + '/images/' + n.id;
const error = (e: unknown) =>
  toast({title: 'Chưa lưu được', description: e instanceof Error ? e.message : String(e), tone: 'error'});

async function jpeg(file: File) {
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement('canvas');
  const scale = Math.min(1, 1920 / Math.max(bitmap.width, bitmap.height));
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL('image/jpeg', 0.9);
}
async function attachments(slug: string, notes: ProjectNote[]) {
  const frames = notes.flatMap((note, index) => note.imageName ? [{note, index}] : []);
  async function load(note: ProjectNote) {
    const res = await fetch(imageUrl(slug, note));
    if (!res.ok) throw new Error('Không thể tải khung hình ' + note.label);
    return res.blob();
  }
  if (frames.length <= MAX_CHAT_IMAGES) {
    return Promise.all(frames.map(async ({note}) => new File([await load(note)], note.imageName!, {type: 'image/jpeg'})));
  }

  // Limit memory for long reviews by drawing one frame at a time.
  const files: File[] = [];
  const size = Math.ceil(frames.length / MAX_CHAT_IMAGES);
  for (let i = 0; i < frames.length; i += size) {
    const group = frames.slice(i, i + size);
    const cols = Math.ceil(Math.sqrt(group.length)),
      rows = Math.ceil(group.length / cols);
    const tile = Math.min(900, Math.floor(3600 / cols));
    const canvas = document.createElement('canvas');
    canvas.width = cols * tile;
    canvas.height = rows * tile;
    const ctx = canvas.getContext('2d')!;
    for (const [k, {note, index}] of group.entries()) {
      const pic = await createImageBitmap(await load(note));
      const x = (k % cols) * tile,
        y = Math.floor(k / cols) * tile;
      const sc = Math.min(tile / pic.width, (tile - 42) / pic.height);
      ctx.drawImage(pic, x + (tile - pic.width * sc) / 2, y, pic.width * sc, pic.height * sc);
      pic.close();
      ctx.fillStyle = '#fff';
      ctx.font = '24px sans-serif';
      ctx.fillText('Góp ý ' + (index + 1), x + 10, y + tile - 10);
    }
    const blob = await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Không thể ghép ảnh'))), 'image/jpeg', 0.9),
    );
    files.push(new File([blob], 'feedback-' + i + '.jpg', {type: 'image/jpeg'}));
  }
  return files;
}

export function FeedbackProvider({
  slug,
  sender,
  children,
}: {
  slug: string;
  sender: React.MutableRefObject<ProjectSender | null>;
  children: React.ReactNode;
}) {
  const qc = useQueryClient(),
    key = qk.workspace(slug);
  const q = useQuery({queryKey: key, queryFn: ({signal}) => api<Workspace>(endpoint(slug), {signal})});
  const state = q.data ?? emptyWorkspace();
  const mutation = useMutation({
    scope: {id: 'workspace-' + slug},
    mutationFn: (body: WorkspaceCommand) => api<Workspace>(endpoint(slug), {body}),
    onSuccess: async (data) => {
      await qc.cancelQueries({queryKey: key});
      qc.setQueryData(key, data);
    },
    onError: (e) => {
      error(e);
      void qc.invalidateQueries({queryKey: key});
    },
  });
  const save = mutation.mutateAsync;
  const [target, setTarget] = useState<Target>();
  const [text, setText] = useState(''),
    [basket, setBasket] = useState(false),
    [busy, setBusy] = useState(false);
  const [photo, setPhoto] = useState('');
  const sending = useRef(false);
  useEffect(() => {
    if (!target?.image) {
      setPhoto('');
      return;
    }
    const src = URL.createObjectURL(target.image);
    setPhoto(src);
    return () => URL.revokeObjectURL(src);
  }, [target?.image]);
  const notes = state.notes.filter((n) => n.label !== 'Lệnh' || !n.sent);
  const pending = notes.filter((n) => !n.sent);
  const open = (t: Target) => {
    setTarget(t);
    setText(t.initial ?? '');
  };
  const dispatch = async (notes: ProjectNote[]) => {
    if (!notes.length || sending.current) return false;
    const route = sender.current;
    if (!route?.ready || route.slug !== slug) {
      toast({
        title: 'Đã giữ yêu cầu trong dự án',
        description: 'Chọn tài khoản hoặc chờ phiên hiện tại xong rồi bấm Xem và gửi.',
      });
      return false;
    }
    sending.current = true;
    setBusy(true);
    try {
      const body = notes
        .map((n, i) =>
          [
            notes.length > 1 ? i + 1 + '.' : '',
            n.beat ? scriptTag(n.beat).trimEnd() : n.scene ? '[cảnh ' + n.scene + ']' : '',
            n.label === 'Lệnh' ? '' : n.label,
            n.at == null ? '' : 'Từ giây ' + n.at + (n.until == null ? '' : ' đến giây ' + n.until) + '.',
            n.context,
            n.text,
          ]
            .filter(Boolean)
            .join(' '),
        )
        .join('\n\n');
      if (body.length > 20000) throw new Error('Nội dung vượt quá 20.000 ký tự. Gửi từng góp ý trong danh sách.');
      const files = await attachments(slug, notes);
      const chatId = await route.send(
        body,
        files,
        notes[0].id,
        notes.map((n) => n.id),
      );
      if (!chatId) {
        toast({title: 'Chưa gửi được. Góp ý vẫn còn trong dự án.'});
        return false;
      }
      await qc.invalidateQueries({queryKey: key});
      toast({title: 'Đã chuyển cho ' + (route.engine === 'codex' ? 'Codex' : 'Claude'), tone: 'success'});
      return true;
    } catch (e) {
      error(e);
      void qc.invalidateQueries({queryKey: key});
      return false;
    } finally {
      sending.current = false;
      setBusy(false);
    }
  };
  async function add(t: Target, message: string, send: boolean) {
    const {image, initial: _, ...fields} = t;
    if (!fields.context?.trim()) delete fields.context;
    setBusy(true);
    try {
      const data = await save({action: 'note', note: {...fields, text: message}, image: image ? await jpeg(image) : undefined});
      if (target === t) setTarget(undefined);
      if (send) return await dispatch([data.notes.at(-1)!]);
      toast({title: 'Đã gom góp ý'});
      return true;
    } catch (e) {
      if (image) error(e);
      return false;
    } finally {
      setBusy(false);
    }
  }
  const send = (message: string) => add({label: 'Lệnh'}, message, true);
  useEffect(() => {
    if (!q.isSuccess) return;
    const id = 'studio-idea-' + slug;
    const idea = sessionStorage.getItem(id);
    if (!idea) return;
    let tries = 0;
    const handle = setInterval(() => {
      if (!sender.current?.ready && ++tries < 24) return;
      clearInterval(handle);
      sessionStorage.removeItem(id);
      void send('/make-reel ' + idea);
    }, 250);
    return () => clearInterval(handle);
  }, [slug, q.isSuccess]);
  return (
    <Context.Provider value={{state, notes, pendingCount: pending.length, open, send, request: (t, message) => add(t, message, true), save, show: () => setBasket(true)}}>
      {children}
      <Dialog
        open={!!target}
        onOpenChange={(v) => {
          if (!v && !busy) setTarget(undefined);
        }}
        title={'Góp ý · ' + (target?.label ?? '')}
        footer={
          <>
            <Button disabled={busy || !text.trim()} icon={<ListPlus size={17} />} onClick={() => void add(target!, text, false)}>
              Gom yêu cầu
            </Button>
            <Button
              variant="primary"
              loading={busy}
              disabled={!text.trim()}
              icon={<Send size={16} />}
              onClick={() => void add(target!, text, true)}
            >
              Gửi ngay
            </Button>
          </>
        }
      >
        {photo && <img className={s.shot} alt="Khung hình được góp ý" src={photo} />}
        {target?.context && <blockquote className={s.quote}>{target.context}</blockquote>}
        <Textarea
          rows={4}
          autoFocus
          placeholder="Bạn muốn thay đổi điều gì?"
          aria-label="Nội dung góp ý"
          maxLength={8000}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
      </Dialog>
      <Dialog
        open={basket}
        onOpenChange={setBasket}
        title="Góp ý của dự án"
        size="lg"
        footer={
          <Button
            variant="primary"
            loading={busy}
            disabled={!pending.length}
            onClick={() =>
              void dispatch(pending).then((ok) => {
                if (ok) setBasket(false);
              })
            }
          >
            Gửi {pending.length} yêu cầu
          </Button>
        }
      >
        {!notes.length && <p>Chưa có góp ý.</p>}
        {notes
          .slice()
          .reverse()
          .map((n) => (
            <div className={s.note} key={n.id}>
              {n.imageName && <img loading="lazy" width="68" alt={n.label} src={imageUrl(slug, n)} />}
              <div>
                <b>{n.label}</b>
                <p>{n.text}</p>
                {n.sent && <small>Đã chuyển cho {n.sent.engine === 'codex' ? 'Codex' : 'Claude'}</small>}
              </div>
              {!n.sent && (
                <Button size="sm" disabled={busy} onClick={() => void dispatch([n])}>
                  Gửi
                </Button>
              )}
              <IconButton
                label="Bỏ góp ý"
                disabled={busy}
                icon={<X size={16} />}
                onClick={() => mutation.mutate({action: 'remove', id: n.id})}
              />
            </div>
          ))}
      </Dialog>
    </Context.Provider>
  );
}

export function NoteButton() {
  const {notes, pendingCount: pending, show} = useFeedback();
  return (
    <Button
      size="sm"
      aria-label={pending ? pending + ' · Xem và gửi' : 'Góp ý của dự án'}
      title="Góp ý của dự án"
      icon={<MessageSquareText size={16} />}
      variant={pending ? 'primary' : 'ghost'}
      onClick={show}
    >
      {pending ? pending + ' · Xem và gửi' : notes.length}
    </Button>
  );
}

function PreviewChoice({name}: {name: string}) {
  const library = useLibrary(),
    voices = useVoices(),
    music = useMusic(),
    sfx = useSfx();
  const media = library.data?.data[name];
  const file = encodeURIComponent(name);
  if (media?.type === 'video')
    return <video className={s.choice} aria-label={name} preload="none" controls src={'/library/' + file} />;
  if (media?.type === 'image') return <img className={s.choice} alt={name} src={'/library/' + file} />;
  const voice = voices.data?.find((v) => v.name === name);
  const audio = voice
    ? '/' + voice.ref
    : music.data?.some((v) => v.name === name)
      ? '/music/' + file
      : sfx.data?.some((v) => v.name === name)
        ? '/sfx/' + file
        : null;
  return audio ? <audio className={s.choice} aria-label={name} preload="none" controls src={audio} /> : null;
}

export function useDecisionStatus(slug: string) {
  const {state} = useFeedback();
  const run = useChatRuns().find((r) => r.slug === slug);
  const chat = useChat(run?.id ?? null).data;
  const prompts = useMemo(() => currentTurn(chat?.events ?? []).requests.filter(p => p.questions?.length), [chat?.events]);
  const count = state.decisions.length + prompts.reduce((n, p) => n + (p.questions?.length ?? 0), 0);
  return {count, prompts, run, engine: chat?.chat.engine};
}

export function Decisions({slug}: {slug: string}) {
  const {state, save, send} = useFeedback();
  const {run, prompts, count, engine} = useDecisionStatus(slug);
  const key = 'studio-answers-' + slug;
  const [answers, set] = useState<Record<string, string>>(() => {
    try {
      return JSON.parse(sessionStorage.getItem(key) ?? '{}');
    } catch {
      return {};
    }
  });
  useEffect(() => {
    try {
      sessionStorage.setItem(key, JSON.stringify(answers));
    } catch {
      /* memory only */
    }
  }, [answers, key]);
  const [saving, setSaving] = useState(false);
  const questions = state.decisions;
  if (!count) return null;
  const engines = new Set([...questions.map((d) => d.engine), ...(prompts.length ? [engine] : [])]);
  const assistant = engines.size === 1 && (engines.has('claude') ? 'Claude' : engines.has('codex') ? 'Codex' : '');
  const confirm = async (id?: string) => {
    const list = questions.filter((d) => (!id || id === d.id) && answers[d.id]?.trim());
    if (!list.length) return;
    setSaving(true);
    try {
      const left = await save({action: 'answers', answers: Object.fromEntries(list.map((d) => [d.id, answers[d.id]]))});
      set(Object.fromEntries(Object.entries(answers).filter(([id]) => left.decisions.some((d) => d.id === id))));
      if (!left.decisions.length)
        await send(
          'Đã trả lời các lựa chọn. Tiếp tục theo các câu trả lời trong workspace.json của dự án. ' +
            list.map((d) => d.title + ' — ' + answers[d.id]).join('\n'),
        );
    } catch {
      /* The failed mutation has its own message. */
    } finally {
      setSaving(false);
    }
  };
  return (
    <details className={s.decisions} open key={prompts.map((p) => p.id).join(',') || 'saved'}>
      <summary>
        <MessageCircleQuestion size={18} aria-hidden />
        <span>Chờ bạn quyết định · {count}</span>
        {assistant && <small>{assistant}</small>}
        <ChevronDown size={17} aria-hidden />
      </summary>
      <div className={s.decisionBody}>
        {prompts.map(
          (p) =>
            run && (
              <ChatTimelinePrompt
                key={run.id + p.id}
                request={p}
                workspace
                active
                onAnswer={(id, answer) => api('/chats/' + run.id + '/answer', {body: {id, ...answer}})}
              />
            ),
        )}
        {questions.map((d) => (
          <div className={s.question} key={d.id}>
            <b>{d.title}</b>
            <div className={s.actions}>
              {d.options.map((v) => (
                <Button
                  size="sm"
                  key={v}
                  aria-pressed={v === answers[d.id]}
                  variant={v === answers[d.id] ? 'primary' : 'secondary'}
                  onClick={() => set({...answers, [d.id]: v})}
                >
                  {v}
                </Button>
              ))}
            </div>
            {d.options.includes(answers[d.id]) && <PreviewChoice name={answers[d.id]} />}
            <div className={s.actions}>
              <input
                placeholder="Ý kiến của bạn"
                aria-label={d.title}
                value={answers[d.id] ?? ''}
                onChange={(e) => set({...answers, [d.id]: e.target.value})}
              />
              <Button size="sm" disabled={!answers[d.id]?.trim() || saving} onClick={() => void confirm(d.id)}>
                Xác nhận
              </Button>
            </div>
          </div>
        ))}
        {questions.length > 1 && (
          <Button
            variant="primary"
            disabled={saving || !questions.every((d) => answers[d.id]?.trim())}
            icon={<Check size={16} />}
            onClick={() => void confirm()}
          >
            Xác nhận tất cả
          </Button>
        )}
      </div>
    </details>
  );
}
