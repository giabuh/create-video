import {useMutation, useQuery, useQueryClient, type QueryClient} from '@tanstack/react-query';
import {useSyncExternalStore} from 'react';
import type {ChatAccount, ChatDetail, ChatMeta, ChatModels, ChatRun, AccessMode, Engine, ServerEvent} from '../../shared/types.ts';
import {toast} from '../ui/Toast.tsx';
import {api} from './client.ts';

export const chatKeys = {
  accounts: ['chat-accounts'] as const,
  models: ['chat-models'] as const,
  list: ['chats'] as const,
  one: (id: string) => ['chat', id] as const,
};

export const useChatAccounts = () =>
  useQuery({queryKey: chatKeys.accounts, queryFn: ({signal}) => api<ChatAccount[]>('/chat/accounts', {signal})});
export const useChatModels = () => useQuery({queryKey: chatKeys.models, queryFn: ({signal}) => api<ChatModels>('/chat/models', {signal})});
export const useChatSkills = () =>
  useQuery({
    queryKey: ['chat-skills'],
    staleTime: 60_000,
    queryFn: ({signal}) => api<{name: string; description: string}[]>('/chat/skills', {signal}),
  });
export const useChats = () => useQuery({queryKey: chatKeys.list, queryFn: ({signal}) => api<ChatMeta[]>('/chats', {signal})});
// poll: fallback while a turn we sent is open, in case the SSE stream silently died (e.g. the API restarted behind the dev proxy)
export const useChat = (id: string | null, poll = false) =>
  useQuery({
    queryKey: chatKeys.one(id ?? ''),
    enabled: id !== null,
    refetchInterval: poll ? 15_000 : false,
    queryFn: ({signal}) => api<ChatDetail>(`/chats/${id}`, {signal}),
  });
export function useCreateChat() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: {slug: string | null; engine?: Engine}) => api<ChatMeta>('/chats', {body: v}),
    onSuccess: chat => {
      // Seed the detail: an invalidation during a first fetch that has no data yet is swallowed (react-query), so the SSE events of the first turn would be lost.
      qc.setQueryData<ChatDetail>(chatKeys.one(chat.id), {chat, events: []});
      return qc.invalidateQueries({queryKey: chatKeys.list});
    },
  });
}
export function useSendChat() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      ...body
    }: {
      id: string;
      text: string;
      requestId?:string;
      noteIds?:string[];
      account: string;
      model?: string;
      effort?: string;
      screen: string;
      slug: string | null;
      overview?: boolean;
      images?: string[];
      access?: AccessMode;
      mode?: string;
    }) => api<void>(`/chats/${id}/messages`, {body}),
    onSuccess: (_r, {id}) => {
      void qc.invalidateQueries({queryKey: chatKeys.one(id)});
      void qc.invalidateQueries({queryKey: chatKeys.list});
    },
  });
}
export const chatImageUrl = (chatId: string, name: string): string => `/api/chats/${chatId}/images/${name}`;
export async function uploadChatImage(chatId: string, file: File, name: string): Promise<string> {
  const res = await fetch(`/api/chats/${chatId}/images/${encodeURIComponent(name)}`, {method: 'PUT', body: file});
  const j = (await res.json().catch(() => null)) as {name?: string; error?: string} | null;
  if (!res.ok || !j?.name) throw new Error(j?.error ?? `Tải ảnh lỗi (${res.status})`);
  return j.name;
}
export const useStopChat = () => useMutation({mutationFn: (id: string) => api<void>(`/chats/${id}/stop`, {method: 'POST'})});

// Live state from SSE; module-level because the panel can close and reopen.
let busy: string | null = null;
let runs: ChatRun[] = [];
type Stream = NonNullable<ChatDetail['live']>;
const blank: Stream = {draft: '', output: {}};
let streams = new Map<string, Stream>();
const subs = new Set<() => void>();
const subscribe = (f: () => void) => {
  subs.add(f);
  return () => {
    subs.delete(f);
  };
};
const emit = () => subs.forEach(f => f());

// Keep the full stream, but notify React once per burst of CLI tokens.
let streamTimer: ReturnType<typeof setTimeout> | undefined;
function emitStream() {
  const interval = typeof document !== 'undefined' && document.hidden ? 1000 : 100;
  streamTimer ??= setTimeout(() => { streamTimer = undefined; emit(); }, interval);
}

export function onChatEvent(ev: Extract<ServerEvent, {type: 'chat' | 'chatBusy' | 'chatChanged'}>, qc: QueryClient): void {
  if (ev.type === 'chatBusy') {
    busy = ev.chatId;
    runs = ev.runs ?? [];
    if (ev.live) streams = new Map(Object.entries(ev.live));
    for (const id of streams.keys()) if (!runs.some(r => r.id === id)) streams.delete(id);
    if (!busy) void qc.invalidateQueries({queryKey: chatKeys.accounts});
    emit();
    return;
  }
  const id = ev.chatId;
  if (ev.type === 'chat') {
    const e = ev.event,
      stream = streams.get(id) ?? blank;
    if (e.kind === 'delta') streams.set(id, {...stream, draft: stream.draft + e.text});
    if (e.kind === 'output')
      streams.set(id, {...stream, output: {...stream.output, [e.id]: ((stream.output[e.id] ?? '') + e.text).slice(-24000)}});
    if (e.kind === 'text') streams.set(id, {...stream, draft: ''});
    if (e.kind === 'tool' && e.id && e.status !== 'running' && e.output !== undefined && Object.hasOwn(stream.output, e.id)) {
      const output = {...stream.output};
      delete output[e.id];
      streams.set(id, {...stream, output});
    }
    if (e.kind === 'done' || e.kind === 'error' || e.kind === 'request') {
      if (e.kind !== 'request') streams.delete(id);
      const c = qc.getQueryData<ChatDetail>(chatKeys.one(id))?.chat;
      const title = e.kind === 'done' ? 'Đã hoàn tất lượt chat' : e.kind === 'request' ? 'Đang chờ bạn trả lời' : 'Lượt chat đã dừng';
      if (
        document.hidden &&
        localStorage.getItem('chat-notify') === '1' &&
        typeof Notification !== 'undefined' &&
        Notification.permission === 'granted'
      ) {
        try {
          new Notification(title, {body: c?.title, tag: id});
        } catch {
          /* Unsupported on some mobile browsers. */
        }
      } else if (
        !qc
          .getQueryCache()
          .find({queryKey: chatKeys.one(id)})
          ?.isActive()
      )
        toast({title, description: c?.title});
    }
    if (e.kind === 'delta' || e.kind === 'output') return emitStream();
    emit();
    const key = chatKeys.one(id);
    const state = qc.getQueryState<ChatDetail>(key);
    const cached = state?.data;
    // A concurrent snapshot can include this event already. A gap or a fetch in
    // progress needs reconciliation with the persisted transcript.
    if (cached && state.fetchStatus === 'idle' && !state.isInvalidated && ev.index !== undefined && ev.index <= cached.events.length) {
      if (ev.index === cached.events.length) qc.setQueryData(key, {...cached, events: [...cached.events, e]});
    } else {
      void qc.invalidateQueries({queryKey: key});
    }
  } else {
    void qc.invalidateQueries({queryKey: chatKeys.one(id)});
  }
  if (ev.type === 'chatChanged' || ev.event.kind === 'user' || ev.event.kind === 'done' || ev.event.kind === 'error')
    void qc.invalidateQueries({queryKey: chatKeys.list});
}
export function resetChatDrafts(): void {
  streams.clear();
  emit();
}
export const getChatDraft = (id: string) => streams.get(id)?.draft ?? '';
export const useChatDrafting = (id: string | null) => useSyncExternalStore(subscribe, () => !!id && !!getChatDraft(id));
export const useChatStream = (id: string | null) => useSyncExternalStore(subscribe, () => (id ? (streams.get(id) ?? blank) : blank));
export const useChatRuns = () => useSyncExternalStore(subscribe, () => runs);
// Panel open state: any screen (e.g. the editor top bar) can open it.
let panelOpen = false;
export function setChatOpen(o: boolean): void {
  panelOpen = o;
  emit();
}
export const useChatOpen = (): boolean => useSyncExternalStore(subscribe, () => panelOpen);
export const useChatBusy = (slug?: string): string | null =>
  useSyncExternalStore(subscribe, () => (slug ? (runs.find(r => !r.slug || r.slug === slug)?.id ?? null) : busy));
export const useChatDraft = (id: string | null): string => useSyncExternalStore(subscribe, () => (id ? (getChatDraft(id) ?? '') : ''));

// Text queued for the chat input (the Editor's "Sửa chỗ này"); the chat body takes it into its input.
let insert = '';
export function insertChatText(text: string): void {
  insert += text;
  emit();
}
export const useChatInsert = (): string => useSyncExternalStore(subscribe, () => insert);
export function takeChatInsert(): string {
  const t = insert;
  insert = '';
  if (t) emit();
  return t;
}
