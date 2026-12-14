import {memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState} from 'react';
import {useQueryClient} from '@tanstack/react-query';
import {
  ArrowDown,
  ArrowUp,
  AtSign,
  Bell,
  ChevronDown,
  Clapperboard,
  FileText,
  GitFork,
  History as HistoryIcon,
  ListPlus,
  MoreHorizontal,
  Paperclip,
  Plus,
  Settings2,
  ShieldCheck,
  Slash,
  Square,
  Star,
  Terminal,
  X,
} from 'lucide-react';
import {Link, matchPath, useLocation} from 'react-router';
import {variantCommand, variantSkill} from '../../shared/variants.ts';
import type {AccessMode, ChatEvent, ChatMeta, Engine} from '../../shared/types.ts';
import {Button, ConfirmDialog, Dialog, DropdownMenu, IconButton, Select, Spinner, Textarea, toast} from '../ui/index.ts';
import {
  chatKeys,
  takeChatInsert,
  useChat,
  useChatAccounts,
  useChatRuns,
  useChatStream,
  useChatDrafting,
  useChatInsert,
  useChatModels,
  useChatSkills,
  useChats,
  useCreateChat,
  useSendChat,
  useStopChat,
} from '../api/chat.ts';
import {api} from '../api/client.ts';
import {useJobs} from '../api/events.ts';
import {useConfig} from '../api/hooks.ts';
import {Thumb} from '../screens/Editor/SceneThumb.tsx';
import {currentTurn} from './chatView.ts';
import {ChatQuota} from './ChatQuota.tsx';
import {ChatTimeline} from './ChatTimeline.tsx';
import {ACCEPT, ChatMedia, PendingMedia, uploadMedia, validateMedia, useCapturedFrame, takeCapturedFrame} from './ChatMedia.tsx';
import {ChangeReview} from './ChangeReview.tsx';
import {Clock, Compare, engineName, History, Queue, Results, report} from './ChatTools.tsx';
import {prompts, suggestions, useReferences, type Suggestion} from './chatCommands.ts';
import s from './ChatPanel.module.css';

type Panel = 'history' | 'settings' | 'compare' | 'favorites' | 'access' | 'results' | null;
const accessLabels = {workspace: 'Thư mục làm việc', read: 'Chỉ tư vấn', full: 'Toàn quyền'};
// The server alone starts a research turn; it is shown, never offered as a choice.
const modeLabels: Record<AccessMode, string> = {...accessLabels, research: 'Đọc nguồn'};
const uploads = new Map<string, File[]>();
function stored<T>(key: string, value: T): T {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null') ?? value;
  } catch {
    return value;
  }
}
function keep(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* Browsing with storage disabled. */
  }
}

// Typing, job progress and the surrounding editor need not rebuild the transcript.
// Only this subtree subscribes to the actual token stream.
const Conversation = memo(function Conversation({
  chatId, engine, events, running, verbose, blocked, fork, jump, activeSlug, projectRoot, variantNames,
}: {
  activeSlug?: string;
  projectRoot?: string;
  variantNames?: Record<string, string>;
  jump?:(pane:'video'|'script',id?:string)=>void;
  chatId: string; engine: Engine; events: ChatEvent[]; running: boolean; verbose: boolean; blocked: boolean;
  fork(id: string, engine: Engine, index: number): void;
}) {
  const stream = useChatStream(chatId);
  const onFork = useCallback((index: number) => fork(chatId, engine, index), [fork, chatId, engine]);
  return (
    <ChatTimeline chatId={chatId} engine={engine} events={events} running={running} verbose={verbose}
      activeSlug={activeSlug} projectRoot={projectRoot} variantNames={variantNames}
      jump={jump} draft={stream.draft} output={stream.output} onFork={onFork}
      onAnswer={(id, answer) => api('/chats/' + chatId + '/answer', {body: {id, ...answer}})}
      media={name => <ChatMedia chatId={chatId} name={name} />}
      checkpoint={(id, files) => (
        <div data-review>
          <ChangeReview chatId={chatId} id={id} files={files} busy={running || blocked} variantNames={variantNames} />
        </div>
      )}
    />
  );
});

export type ProjectSender = {
  slug: string;
  engine: Engine;
  ready: boolean;
  chatId:string|null;
  send(text:string, files?:File[], requestId?:string,noteIds?:string[]):Promise<string | undefined>;
  sendTo(targetSlug: string, text: string, attachments?: File[]): Promise<string | undefined>;
};

export function ChatBody({
  active,
  sender,
  autoFocus = true,
  onPane,
  projectRoot,
  overview = false,
  variantNames,
  onVariantRequest,
}: {
  active: boolean;
  sender?:React.MutableRefObject<ProjectSender|null>;
  autoFocus?: boolean;
  projectRoot?: string;
  overview?: boolean;
  variantNames?: Record<string, string>;
  onVariantRequest?(text: string, clear: () => void, attachments: File[]): boolean;
  onPane?: (pane: 'script' | 'video',id?:string) => void;
}) {
  const {pathname} = useLocation();
  const slug = matchPath('/p/:slug/*', pathname)?.params.slug ?? null;
  const owner = projectRoot ?? slug;
  const storage = 'chat-last-' + (owner ?? 'global');
  const [picked, pick] = useState(() => stored<string | null>(storage, null));
  useLayoutEffect(() => pick(stored<string | null>(storage, null)), [storage]);
  const chats = useChats(),
    accounts = useChatAccounts(),
    create = useCreateChat(),
    qc = useQueryClient();
  const visible = chats.data?.filter(c => !c.archived && (!owner || c.slug === owner)) ?? [];
  const selected = visible.find(c => c.id === picked) ?? visible[0];
  useEffect(() => {
    if (selected && !visible.some(c => c.id === picked)) pick(selected.id);
  }, [selected?.id, picked]);
  const chatId = selected?.id ?? null;
  const [panel, open] = useState<Panel>(null);
  const runs = useChatRuns(),
    run = runs.find(r => r.id === chatId);
  const detail = useChat(chatId, !!run);
  const chat = selected ?? detail.data?.chat;
  const engine = chat?.engine ?? accounts.data?.[0]?.engine ?? 'claude';
  const canUse = (e: Engine) => accounts.data?.some(a => a.engine === e);
  const select = useCallback((id: string) => {
    pick(id);
    keep(storage, id);
    open(null);
  }, [storage]);
  const start = async (e: Engine) => {
    try {
      const c = await create.mutateAsync({slug: owner, engine: e});
      select(c.id);
    } catch (err) {
      report(err);
    }
  };
  const fork = useCallback(async (id: string, e: Engine, index?: number, compact = false) => {
    try {
      const c = await api<ChatMeta>('/chats/' + id + '/fork', {body: {engine: e, index, compact}});
      if (slug && !compact && index===undefined && e!==engine) {
        const previous='chat-input-'+id, next='chat-input-'+c.id;
        keep(next,stored(previous,''));
        const attachments=uploads.get(previous);
        if (attachments) uploads.set(next,[...attachments]);
      }
      await qc.invalidateQueries({queryKey: chatKeys.list});
      select(c.id);
    } catch (err) {
      report(err);
    }
  }, [qc, select, slug, engine]);
  const handoff = engine === 'claude' ? 'codex' : 'claude';
  const [verbose, setVerbose] = useState(false);
  const [notify, setNotify] = useState(() => stored<number>('chat-notify', 0) === 1);
  const toggleNotifications = async () => {
    if (!notify && (typeof Notification === 'undefined' || (await Notification.requestPermission()) !== 'granted')) {
      toast({title: 'Trình duyệt chưa cho phép thông báo'});
      return;
    }
    keep('chat-notify', notify ? 0 : 1);
    setNotify(!notify);
  };
  const [favorites, setFavorites] = useState(() => stored<string[]>('chat-saved', []));
  const save = (next: string[]) => {
    keep('chat-saved', next);
    setFavorites(next);
  };
  const scope = slug ?? chat?.slug ?? null;
  const key = 'chat-input-' + (chatId ?? storage);
  const [draft, write] = useState(() => ({key, text: stored(key, ''), files: uploads.get(key) ?? []}));
  const {text, files} = draft;
  useLayoutEffect(() => {
    if (key !== draft.key) write({key, text: stored(key, ''), files: uploads.get(key) ?? []});
  }, [key, draft.key]);
  useEffect(() => {
    keep(draft.key, draft.text);
    if (draft.files.length) uploads.set(draft.key, draft.files);
    else uploads.delete(draft.key);
  }, [draft]);
  const setText = (text: string) => write(cur => ({...cur, text}));
  const addFiles = (list: File[]) => {
    const ok: File[] = [];
    for (const f of list) {
      const err = files.length + ok.length >= 4 ? 'Tối đa 4 tệp mỗi tin' : validateMedia(f);
      if (err) toast({title: err, tone: 'error'});
      else ok.push(f);
    }
    write(cur => ({...cur, files: [...cur.files, ...ok].slice(0, 4)}));
  };
  const pending = useChatInsert(),
    capture = useCapturedFrame();
  const fileRef = useRef<HTMLInputElement>(null),
    foot = useRef<HTMLDivElement>(null);
  const focus = () => foot.current?.querySelector('textarea')?.focus();
  const insert = (t: string) => {
    write(cur => ({...cur, text: cur.text + (cur.text && !/\s$/.test(cur.text) ? ' ' : '') + t}));
    focus();
  };
  useEffect(() => {
    if (!active) return;
    const t = takeChatInsert();
    if (t) insert(t);
  }, [pending, active]);
  useEffect(() => {
    if (!active) return;
    const f = takeCapturedFrame();
    if (f) addFiles([f]);
  }, [capture, active]);
  const creating = useRef(false);
  const [account, setAccount] = useState(''),
    [model, setModel] = useState('default'),
    [effort, setEffort] = useState('default');
  const config = useConfig();
  const preference = config.data?.data.defaults.chatAccess;
  const defaultAccess = preference === 'full' || preference === 'read' ? preference : 'workspace';
  const [override, setAccess] = useState<AccessMode>();
  const access = override ?? defaultAccess;
  const composerAccess = overview ? 'read' : access;
  const models = useChatModels().data?.[engine] ?? [],
    skills = useChatSkills();
  useLayoutEffect(() => {
    if (creating.current) return;
    setAccount(chat?.account ?? '');
    setModel(chat?.model ?? 'default');
    setEffort(chat?.effort ?? 'default');
    setAccess(chat?.access === 'read' ? 'read' : undefined);
  }, [chatId]);
  const eligible = accounts.data?.filter(a => a.engine === engine) ?? [];
  const acct = eligible.find(a => a.name === account) ?? eligible[0];
  const chosen = models.find(m => m.value === model);
  const efforts = chosen?.efforts ?? models[0]?.efforts.filter(e => models.every(m => m.efforts.includes(e))) ?? [];
  const eff = efforts.includes(effort) ? effort : undefined;
  const drafting = useChatDrafting(chatId);
  const events = detail.data?.events ?? [];
  const running = !!run;
  const other = runs.find(r => r.id !== chatId && (!scope || !r.slug || r.slug === scope));
  const job = useJobs().find(j => scope && j.project === scope && (j.state === 'queued' || j.state === 'running'));
  const usage = events.findLast(e => e.kind === 'usage'),
    done = events.findLast(e => e.kind === 'done');
  const percent = usage?.context !== undefined && usage.window ? Math.round((usage.context * 100) / usage.window) : null;
  const {lastTool, requests} = useMemo(() => currentTurn(events), [events]);
  const waiting = running && requests.length > 0;
  const sameTarget = run?.slug === scope && !!run.overview === overview;
  const directReady = sameTarget && !!run?.interactive && !waiting && run.access === composerAccess && run.account === acct?.name;
  const [skillsOnly, setSkillsOnly] = useState(false);
  const [hi, setHi] = useState(0),
    [dismissed, dismiss] = useState(false);
  const {refs, data} = useReferences(scope, /(?:^|\s)@[^\s]*$/.test(text));
  const options: Suggestion[] = dismissed
    ? []
    : skillsOnly && text.startsWith('/') && !text.includes(' ')
      ? (skills.data ?? []).filter(k => k.name.includes(text.slice(1)))
      : suggestions(text, skills.data ?? [], refs);
  const activeIndex = Math.min(hi, options.length - 1);
  const pickList = useRef<HTMLDivElement>(null);
  useEffect(() => {
    pickList.current?.querySelector('[aria-selected=true]')?.scrollIntoView({block: 'nearest'});
  }, [activeIndex]);
  const log = useRef<HTMLDivElement>(null),
    inner = useRef<HTMLDivElement>(null);
  const follow = useRef(true),
    [away, setAway] = useState(false);
  const bottom = () => {
    follow.current = true;
    setAway(false);
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  };
  useLayoutEffect(() => {
    if (!active || !log.current || !inner.current) return;
    bottom();
    const ro = new ResizeObserver(() => {
      if (follow.current) bottom();
    });
    ro.observe(log.current);
    ro.observe(inner.current);
    if (autoFocus) focus();
    return () => ro.disconnect();
  }, [active, chatId, autoFocus, detail.isSuccess]);
  const stop = useStopChat(),
    send = useSendChat();
  const halt = () => {
    if (chatId && running) stop.mutate(chatId, {onError: report});
  };
  const [sending, busy] = useState(false),
    lock = useRef(false);
  const ready = !config.isPending && !!acct && !sending && !create.isPending && !!chats.data && (!chatId || !!detail.data) && !other;
  const canSend = ready && !!(text.trim() || files.length);
  const newMenu = (
    <DropdownMenu
      align="end"
      trigger={<IconButton label="Phiên mới" icon={<Plus size={18} />} disabled={sending || create.isPending} />}
      items={(['claude', 'codex'] as const).map(e => ({
        label: 'Phiên ' + engineName(e),
        disabled: !canUse(e),
        onSelect: () => void start(e),
      }))}
    />
  );
  const exec = (cmd: string) => {
    const clear = () => {
      setText('');
      dismiss(true);
    };
    switch (cmd) {
      case 'new':
        clear();
        void start(engine);
        break;
      case 'resume':
        clear();
        open('history');
        break;
      case 'model':
      case 'effort':
      case 'context':
      case 'status':
      case 'permissions':
        clear();
        open('settings');
        break;
      case 'compact':
      case 'fork':
      case 'handoff':
        clear();
        if (chatId) void fork(chatId, cmd === 'handoff' ? handoff : engine, undefined, cmd === 'compact');
        else toast({title: 'Chưa có phiên để tạo nhánh'});
        break;
      case 'stop':
        clear();
        halt();
        break;
      case 'skills':
        setSkillsOnly(true);
        setText('/');
        dismiss(false);
        break;
      case 'diff': {
        clear();
        const el = log.current
          ?.querySelectorAll<HTMLElement>('[data-review]')
          ?.item((log.current?.querySelectorAll('[data-review]').length ?? 0) - 1);
        if (!el) toast({title: 'Chưa có thay đổi trong phiên này'});
        else {
          el.scrollIntoView({block: 'center'});
          el.querySelector('button')?.click();
        }
        break;
      }
      case 'compare':
      case 'favorites':
        clear();
        open(cmd);
        break;
      default:
        return false;
    }
    return true;
  };
  const choose = (opt: Suggestion) => {
    if (opt.value) {
      setText(text.replace(/@[^\s]*$/, () => opt.value + ' '));
    } else if (!exec(opt.name)) setText('/' + opt.name + ' ');
    setHi(0);
    focus();
  };
  async function submit(queue = false, direct?: string, attachments?:File[], requestId?:string,noteIds?:string[],
    target?: {slug: string; chatId: string | null}) {
    if (lock.current || !acct || (!direct && !canSend)) return;
    const t = (direct ?? text).trim();
    const variant = !direct && variantCommand.test(t);
    if (!direct && (!files.length || variant) && onVariantRequest?.(t, () => {
      // The confirmation can outlive this view or create the first chat in the project.
      if (stored(key, '') === text) keep(key, '');
      if (uploads.get(key) === files) uploads.delete(key);
      write(cur => cur.text === text && (cur.key === key || !chatId) ? {...cur, text: '', files: []} : cur);
    }, files)) return;
    if (variant) {
      toast({title: 'Mở video nguồn trong trình dựng rồi gửi lại /' + variantSkill + '.', tone: 'info'});
      return;
    }
    const match = /^\/([\w-]+)(?:\s+([\s\S]*))?$/.exec(t);
    if (!direct && match && !match[2] && exec(match[1])) return;
    if (match?.[1] === 'plan' && running && directReady && !queue) {
      toast({title: 'Hãy xếp hàng kế hoạch cho lượt mới.'});
      return;
    }
    const promptText = match && Object.hasOwn(prompts, match[1]) ? [prompts[match[1]], match[2]].filter(Boolean).join(' ') : t;
    lock.current = true;
    busy(true);
    const existing = target?.chatId ?? chatId;
    let id = existing;
    try {
      if (!id) {
        creating.current = true;
        id = (await create.mutateAsync({slug: owner, engine})).id;
      }
      const images: string[] = [];
      for (const f of (direct ? attachments ?? [] : files)) images.push(await uploadMedia(id, f));
      const mode = target ? 'auto' : running ? (queue || !directReady ? 'queue' : 'steer') : 'send';
      await send.mutateAsync({
        id,
        requestId,noteIds,
        text: promptText,
        account: acct.name,
        model: chosen?.value,
        effort: eff,
        screen: target ? '/p/' + target.slug : pathname,
        slug: target?.slug ?? scope,
        overview: !direct && overview,
        images,
        mode,
        access: match?.[1] === 'plan' ? 'read' : direct ? access : composerAccess,
      });
      if (mode === 'steer') toast({title: engine === 'claude' ? 'Đã gửi vào phiên Claude' : 'Codex đã nhận bổ sung'});
      if (!direct) {
        uploads.delete(key);
        keep(key, '');
        write(cur => (cur.key === key ? {key, text: '', files: []} : cur));
      }
      if (!existing) {
        if (direct) {
          keep('chat-input-' + id, text);
          uploads.set('chat-input-' + id, files);
          write({key: 'chat-input-' + id, text, files});
        }
        select(id);
      }
      bottom();
      return id;
    } catch (err) {
      report(err);
      if (!existing && id) {
        keep('chat-input-' + id, text);
        uploads.set('chat-input-' + id, files);
        select(id);
        write({key: 'chat-input-' + id, text, files});
      }
    } finally {
      creating.current = false;
      lock.current = false;
      busy(false);
    }
  }
  useLayoutEffect(() => {
    if (!sender || !slug) return;
    // A batch holds one sender while the UI rerenders. Start at most one additional
    // provider session, linked to the project conversation. Never fork ordinary chat.
    let batchChatId = chatId;
    let parallelId: string | undefined;
    const assigned = new Map<string,string>();
    sender.current = {
      slug, engine, ready, chatId,
      send:(message, images=[], requestId,noteIds) =>
        ready ? submit(true, message, images, requestId,noteIds) : Promise.resolve(undefined),
      async sendTo(targetSlug, message, attachments = []) {
        if (!ready) return;
        const previous = assigned.get(targetSlug);
        const parallel = !previous && batchChatId && assigned.size % 2 === 1;
        if (parallel && !parallelId) {
          try {
            const fork = await api<ChatMeta>('/chats/' + batchChatId + '/fork', {body: {engine, compact:true}});
            parallelId = fork.id;
            await api('/chats/' + fork.id, {method:'PATCH',body:{title:('Biến thể · ' + (variantNames?.[targetSlug] ?? targetSlug)).slice(0,140)}});
            void qc.invalidateQueries({queryKey:chatKeys.list});
          } catch (e) { report(e); return; }
        }
        const targetId=previous ?? (parallel ? parallelId! : batchChatId);
        const id = await submit(true, message, attachments, undefined, undefined, {slug: targetSlug, chatId: targetId});
        if (id) {
          batchChatId ??= id;
          assigned.set(targetSlug,id);
        }
        return id;
      },
    };
    return () => { sender.current=null; };
  });
  useEffect(() => {
    if (!active) return;
    const keys = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        open('history');
      }
      if ((e.ctrlKey || e.metaKey) && e.key === '.' && running) {
        e.preventDefault();
        halt();
      }
    };
    window.addEventListener('keydown', keys);
    return () => window.removeEventListener('keydown', keys);
  }, [active, running, chatId]);
  const cmd = (prefix: string) => {
    setSkillsOnly(false);
    dismiss(false);
    setHi(0);
    if (prefix === '@') insert('@');
    else setText('/');
    focus();
  };
  const fileOpen = () => fileRef.current?.click();
  const status = waiting
    ? 'Chờ bạn trả lời'
    : lastTool?.status === 'running' && (verbose || lastTool.agent)
      ? (lastTool.agent ? 'Trợ lý con' : lastTool.name) + (lastTool.summary ? ' · ' + lastTool.summary : '')
      : drafting
        ? 'Đang viết…'
        : run?.interactive
          ? 'Đang làm việc…'
          : 'Đang kết nối…';
  const label = engineName(engine);
  const activeName = overview ? 'Tổng quan' : scope && variantNames?.[scope];
  const runName = run?.overview ? 'Tổng quan' : run?.slug && variantNames?.[run.slug];
  const progress = runName ? runName + ' · ' + status : status;
  const savePrompt = () => {
    if (text.trim()) {
      save([...new Set([text.trim(), ...favorites])].slice(0, 40));
      toast({title: 'Đã lưu yêu cầu'});
    } else open('favorites');
  };
  return (
    <div
      className={s.wrap}
      onDragOver={e => {
        if (e.dataTransfer.types.includes('Files')) e.preventDefault();
      }}
      onDrop={e => {
        if (e.dataTransfer.types.includes('Files')) {
          e.preventDefault();
          if (!sending) addFiles([...e.dataTransfer.files]);
        }
      }}
    >
      <header className={s.head}>
        <button
          className={s.title}
          aria-label={'Lịch sử trò chuyện · ' + (chat?.title ?? 'Phiên mới')}
          onClick={() => open('history')}
          title="Lịch sử trò chuyện (Ctrl + Shift + F)"
        >
          <HistoryIcon size={17} />
          <strong>{chat?.title ?? 'Cuộc trò chuyện mới'}</strong>
          <ChevronDown size={14} />
        </button>
        <DropdownMenu
          align="end"
          trigger={
            <button className={s.engine} title="Chuyển trợ lý">
              <Terminal size={15} />
              {label}
              <ChevronDown size={13} />
            </button>
          }
          items={(['claude', 'codex'] as const).map(e => ({
            label: chatId && engine !== e ? 'Bàn giao cho ' + engineName(e) : 'Phiên ' + engineName(e) + ' mới',
            disabled: !canUse(e),
            onSelect: () => (chatId && engine !== e ? void fork(chatId, e) : void start(e)),
          }))}
        />
        {newMenu}
        <DropdownMenu
          align="end"
          trigger={<IconButton label="Tùy chọn chat" icon={<MoreHorizontal size={18} />} />}
          items={[
            {label: 'Lịch sử trò chuyện', onSelect: () => open('history')},
            {
              label: 'Tạo nhánh từ đây',
              icon: <GitFork size={16} />,
              disabled: !chatId,
              onSelect: () => chatId && void fork(chatId, engine),
            },
            {
              label: 'Bàn giao cho ' + engineName(handoff),
              disabled: !chatId || !canUse(handoff),
              onSelect: () => chatId && void fork(chatId, handoff),
            },
            {label: 'Ảnh và báo cáo kiểm tra', disabled: !scope, onSelect: () => open('results')},
            {label: 'So sánh bản render', disabled: !scope, onSelect: () => open('compare')},
            'separator',
            {
              label: verbose ? 'Ẩn nhật ký kỹ thuật' : 'Hiện nhật ký kỹ thuật',
              icon: <Terminal size={16} />,
              onSelect: () => {
                setVerbose(!verbose);
              },
            },
            {label: notify ? 'Tắt thông báo' : 'Bật thông báo', icon: <Bell size={16} />, onSelect: () => void toggleNotifications()},
            {label: 'Yêu cầu đã lưu', onSelect: () => open('favorites')},
            {label: 'Nâng cao', onSelect: () => open('settings')},
          ]}
        />
      </header>
      <div className={s.feed}>
        <div
          className={s.scroll}
          ref={log}
          role="log"
          aria-label="Hội thoại"
          onScroll={e => {
            const el = e.currentTarget;
            follow.current = el.scrollHeight - el.scrollTop - el.clientHeight < 75;
            setAway(!follow.current);
          }}
        >
          <div className={s.inner} ref={inner}>
            {detail.isError || chats.isError ? (
              <Button
                onClick={() => {
                  void detail.refetch();
                  void chats.refetch();
                }}
              >
                Tải lại hội thoại
              </Button>
            ) : chats.isPending || (chatId && detail.isLoading) ? (
              <Spinner label="Đang tải phiên" />
            ) : !events.length && !running ? (
              <div className={s.empty}>
                <Clapperboard size={28} strokeWidth={1.6} />
                <h3>{scope ? 'Bạn muốn làm gì với video này?' : 'Bạn muốn làm video gì?'}</h3>
                <p>{scope ? 'Mô tả ý tưởng hoặc chọn một việc để bắt đầu.' : 'Gửi ý tưởng, ảnh hoặc video tham khảo để bắt đầu.'}</p>
                {[
                  ['Viết kịch bản', '/make-reel Đề xuất 3 hướng kịch bản cho '],
                  ['Gợi ý câu mở đầu', 'Viết 3 câu mở đầu cho '],
                  ['Lập kế hoạch', '/plan '],
                ].map(([title, value]) => (
                  <button key={title} onClick={() => insert(value)}>
                    <FileText size={15} />
                    {title}
                  </button>
                ))}
              </div>
            ) : (
              chatId && (
                <Conversation key={chatId} chatId={chatId} engine={engine} events={events}
                  activeSlug={slug ?? undefined} projectRoot={projectRoot} variantNames={variantNames} running={running} verbose={verbose}
                  blocked={!!other} fork={fork} jump={overview || (running && !sameTarget) ? undefined : onPane} />
              )
            )}
            {variantNames && chat && <div className={s.results}>
              {chat.parent && visible.some(c=>c.id===chat.parent) && <button onClick={()=>select(chat.parent!)}>Về hội thoại gốc</button>}
              {visible.filter(c=>c.parent===chat.id && c.title.startsWith('Biến thể · ')).map(c=>{
                const active=runs.find(r=>r.id===c.id);
                return <button key={c.id} onClick={()=>select(c.id)}>{active?.slug?'Đang làm · '+(variantNames[active.slug]??active.slug):c.title}</button>;
              })}
            </div>}
            {!running && scope && events.length > 0 && (
              <div className={s.results}>
                {variantNames && owner && <Link to={'/p/' + owner + '?overview=1'}>So sánh các bản</Link>}
                {overview ? null : onPane ? (
                  <>
                    <button onClick={() => onPane('script')}>Kịch bản</button>
                    {!!data?.renderProps && <button onClick={() => onPane('video')}>Xem video</button>}
                  </>
                ) : (
                  pathname !== '/p/' + scope && <Link to={'/p/' + scope}>Mở Editor</Link>
                )}
                {!overview && <button onClick={() => open('results')}>Ảnh và báo cáo</button>}
                {!overview && !!data?.versions.length && <Link to={'/p/' + scope + '/renders'}>Bản render · {data.versions[0].name}</Link>}
              </div>
            )}
          </div>
        </div>
        {away && (
          <IconButton className={s.latest} variant="secondary" label="Về tin mới nhất" icon={<ArrowDown size={16} />} onClick={bottom} />
        )}
      </div>
      <div className={s.foot} ref={foot}>
        {running && (
          <div className={s.progress} role="status">
            {waiting ? <Bell size={14} /> : <Spinner size={14} label="Đang chạy" />}
            <span className={s.step} title={progress}>
              {progress}
            </span>
            {run.access !== composerAccess && <b>Đang dùng {modeLabels[run.access]}</b>}
            <Clock since={run.since} />
            <button onClick={halt} title="Ctrl + .">
              <Square size={11} fill="currentColor" />
              Dừng
            </button>
          </div>
        )}
        {!running && !!chat?.queue?.length && <div className={s.note}>Đã tạm dừng. Chọn tin để chạy tiếp hoặc bỏ tin đang chờ.</div>}
        {other && (
          <button className={s.note} onClick={() => (other.slug === scope ? select(other.id) : open('history'))}>
            Dự án đang bận · Xem phiên đang chạy
          </button>
        )}
        {job && (
          <div className={s.note}>
            {job.label} · {job.step} {job.progress != null ? Math.round(job.progress * 100) + '%' : ''}{' '}
            {job.etaSeconds != null ? ' · còn ' + Math.ceil(job.etaSeconds) + 's' : ''}
          </div>
        )}
        {!!chat?.queue?.length && <Queue items={chat.queue} running={running} id={chat.id} variantNames={variantNames} />}
        {options.length > 0 && (
          <div ref={pickList} role="listbox" aria-label="Lệnh và tham chiếu" className={s.options}>
            {options.map((o, i) => (
              <button
                key={i}
                role="option"
                aria-selected={i === activeIndex}
                onMouseDown={e => e.preventDefault()}
                onClick={() => choose(o)}
              >
                {o.scene && (
                  <i>
                    <Thumb scene={o.scene} bg={undefined} />
                  </i>
                )}
                <strong>
                  {o.value ? '@' : '/'}
                  {o.name}
                </strong>
                <span>{o.description}</span>
              </button>
            ))}
          </div>
        )}
        <div className={s.composer}>
          {!!files.length && (
            <div className={s.files}>
              {files.map((f, i) => (
                <PendingMedia key={i} file={f} remove={() => write(cur => ({...cur, files: cur.files.filter((_, j) => i !== j)}))} />
              ))}
            </div>
          )}
          <Textarea
            rows={1}
            autosize
            value={text}
            readOnly={sending || create.isPending || chats.isPending || accounts.isPending || (!!chatId && detail.isLoading)}
            maxLength={20000}
            aria-label={'Tin nhắn cho ' + label}
            placeholder={activeName ? 'Nhắn về ' + activeName + '…' : running ? 'Bổ sung ý hoặc xếp việc tiếp theo…' : 'Nhắn ' + label + ' về video…'}
            onChange={e => {
              if (!e.target.value.startsWith('/')) setSkillsOnly(false);
              setText(e.target.value);
              setHi(0);
              dismiss(false);
            }}
            onPaste={e => {
              if (e.clipboardData.files.length) {
                e.preventDefault();
                addFiles([...e.clipboardData.files]);
              }
            }}
            onKeyDown={e => {
              if (e.nativeEvent.isComposing) return;
              if (options.length) {
                if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                  e.preventDefault();
                  setHi((activeIndex + (e.key === 'ArrowDown' ? 1 : options.length - 1)) % options.length);
                  return;
                }
                if (e.key === 'Escape') {
                  e.preventDefault();
                  e.stopPropagation();
                  dismiss(true);
                  return;
                }
                if (e.key === 'Tab' || (e.key === 'Enter' && !e.shiftKey)) {
                  e.preventDefault();
                  if (e.key === 'Enter' && variantCommand.test(text)) void submit();
                  else choose(options[activeIndex]);
                  return;
                }
              }
              if (e.key === 'ArrowUp' && !text) {
                const prev = events.findLast(v => v.kind === 'user');
                if (prev) {
                  e.preventDefault();
                  setText(prev.text);
                }
                return;
              }
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                void submit(e.ctrlKey || e.metaKey);
              }
            }}
          />
          <div className={s.tools}>
            <input
              type="file"
              hidden
              multiple
              ref={fileRef}
              accept={ACCEPT}
              onChange={e => {
                addFiles([...(e.target.files ?? [])]);
                e.target.value = '';
              }}
            />
            <IconButton
              size="sm"
              label="Đính kèm ảnh, video, âm thanh hoặc PDF"
              icon={<Paperclip size={17} />}
              disabled={sending || files.length >= 4}
              onClick={fileOpen}
            />
            <IconButton size="sm" label="Tham chiếu dự án" icon={<AtSign size={17} />} onClick={() => cmd('@')} />
            <IconButton size="sm" label="Lệnh và kỹ năng" icon={<Slash size={15} />} disabled={!!text} onClick={() => cmd('/')} />
            <IconButton size="sm" label={text ? 'Lưu yêu cầu' : 'Yêu cầu đã lưu'} icon={<Star size={16} />} onClick={savePrompt} />
            <span className={s.space} />
            {running && directReady && (
              <button className={s.add} title="Ctrl + Enter" disabled={!canSend} onClick={() => void submit(true)}>
                <ListPlus size={16} />
                Xếp hàng
              </button>
            )}
            <button
              className={s.send}
              aria-label={running ? (directReady ? 'Bổ sung ngay' : 'Xếp hàng') : 'Gửi tin nhắn'}
              title={running ? (directReady ? 'Bổ sung ngay' : 'Xếp hàng') : 'Gửi tin nhắn'}
              disabled={!canSend}
              onClick={() => void submit()}
            >
              {sending ? <Spinner size={15} label="Đang gửi" /> : running && !directReady ? <ListPlus size={18} /> : <ArrowUp size={19} />}
            </button>
          </div>
        </div>
        <div className={s.meta}>
          <button onClick={() => open('settings')} title="Tài khoản, model và mức suy luận" aria-label="Nâng cao">
            <Settings2 size={14} />
            <b>{chosen?.value ?? usage?.model ?? 'Theo CLI'}</b>
            <span>{eff ? ' · ' + eff : ''}</span>
          </button>
          {percent != null && (
            <button title="Dung lượng ngữ cảnh đã dùng" onClick={() => open('settings')}>
              {percent}%
            </button>
          )}
          <span className={s.space} />
          <button data-full={composerAccess === 'full'} onClick={() => open('settings')}>
            <ShieldCheck size={14} />
            {modeLabels[composerAccess]}
          </button>
        </div>
        {acct && <ChatQuota key={acct.name} account={acct} active={active}/>}
        {!acct && accounts.isFetched && <span className={s.note}>Chưa có tài khoản {label}. Đăng nhập CLI hoặc chọn phiên khác.</span>}
      </div>
      {panel === 'results' && scope && <Results slug={scope} close={() => open(null)} />}
      {panel === 'history' && <History slug={owner} pick={select} onClose={() => open(null)} fork={(id, e) => void fork(id, e)} />}
      {panel === 'compare' && <Compare versions={data?.versions ?? []} close={() => open(null)} />}
      {panel === 'favorites' && (
        <Dialog open title="Yêu cầu đã lưu" onOpenChange={() => open(null)}>
          {!favorites.length && <p>Soạn tin rồi nhấn ngôi sao để lưu trên trình duyệt này.</p>}
          {favorites.map((f, i) => (
            <div className={s.history} key={f}>
              <button
                onClick={() => {
                  insert(f);
                  open(null);
                }}
              >
                {f}
              </button>
              <IconButton label="Bỏ lưu" icon={<X size={16} />} onClick={() => save(favorites.filter((_, j) => i !== j))} />
            </div>
          ))}
        </Dialog>
      )}
      {panel === 'settings' && (
        <Dialog
          open
          title={label + ' · Thiết lập phiên'}
          onOpenChange={() => open(null)}
          footer={
            <Button variant="primary" onClick={() => open(null)}>
              Xong
            </Button>
          }
        >
          <div className={s.settings}>
            <label>
              Tài khoản
              <Select
                aria-label={'Tài khoản ' + label}
                value={acct?.name ?? null}
                onChange={setAccount}
                options={eligible.map(a => ({
                  value: a.name,
                  label: a.name,
                  hint: a.limit?.utilization != null ? Math.round(a.limit.utilization * 100) + '%' : '',
                }))}
              />
            </label>
            <label>
              Model
              <Select
                aria-label="Model"
                value={chosen?.value ?? 'default'}
                onChange={setModel}
                options={[{value: 'default', label: 'Theo CLI'}, ...models.map(m => ({value: m.value, label: m.value}))]}
              />
            </label>
            <label>
              Mức suy luận
              <Select
                aria-label="Effort"
                value={eff ?? 'default'}
                onChange={setEffort}
                options={[{value: 'default', label: 'Theo CLI'}, ...efforts.map(e => ({value: e, label: e}))]}
              />
            </label>
            <label>
              Quyền thao tác
              <Select
                aria-label="Quyền thao tác"
                value={access}
                onChange={v => (v === 'full' && defaultAccess !== 'full' ? open('access') : setAccess(v as AccessMode))}
                options={Object.entries(accessLabels).map(([value, label]) => ({value, label}))}
              />
            </label>
          </div>
          <p className={s.note}>
            {overview && 'Chat ở Tổng quan chỉ tư vấn. Quyền đã chọn áp dụng khi giao việc cho từng video. '}
            {running ? 'Thay đổi áp dụng từ lượt tiếp theo. ' : ''}
            {access === 'workspace'
              ? 'Thư mục làm việc gồm cả mã ứng dụng và các dự án video. CLI có thể hỏi trước khi chạy lệnh.'
              : access === 'read'
                ? 'Chỉ đọc và phân tích.'
                : (engine === 'claude' ? 'Claude · bypassPermissions. ' : 'Codex · YOLO. ') +
                  'Có thể chạy lệnh và sửa tệp ngoài dự án mà không hỏi lại.'}
          </p>
          <p className={s.note}>
            {[
              scope,
              usage?.model,
              usage?.input != null && usage.input + ' token vào',
              usage?.output != null && usage.output + ' token ra',
              usage?.cached != null && usage.cached + ' token cache',
              usage?.context != null &&
                'Ngữ cảnh ' + usage.context.toLocaleString() + (usage.window ? ' / ' + usage.window.toLocaleString() : ''),
              done?.costUsd != null && '~$' + done.costUsd.toFixed(4),
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>
          <p className={s.note}>
            ↑ gọi lại tin gần nhất · Shift + Enter xuống dòng · Ctrl + Enter xếp hàng · Ctrl + . dừng · Ctrl + Shift + F tìm phiên
          </p>
        </Dialog>
      )}
      <ConfirmDialog
        open={panel === 'access'}
        onOpenChange={() => open(null)}
        title="Cấp toàn quyền cho phiên này?"
        description="CLI có thể chạy lệnh và thay đổi tệp ngoài dự án mà không hỏi lại. Chỉ bật nếu bạn tin tưởng nội dung và công cụ đang dùng."
        danger
        confirmLabel="Cấp toàn quyền"
        onConfirm={() => {
          setAccess('full');
          open(null);
        }}
      />
    </div>
  );
}
