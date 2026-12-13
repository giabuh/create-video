import {createContext, useCallback, useContext, useEffect, useMemo, useRef, useState} from 'react';
import type {PlayerRef} from '@remotion/player';
import type {ProjectDetail, RenderProps, Storyboard} from '../../../shared/types.ts';
import type {SaveState} from '../../api/autosave.ts';
import {api} from '../../api/client.ts';
import {useAutosave} from '../../api/autosave.ts';
import {usePreview} from '../../api/hooks.ts';
import {useChatBusy} from '../../api/chat.ts';
import {useDoneJobIds} from '../../api/events.ts';
import {mergeEdits} from '../../../shared/merge.ts';
import {Button, Dialog, toast} from '../../ui/index.ts';
import {sceneStart, shouldAdopt} from './editorState.ts';
import {createHistory, editKey} from './history.ts';
import {summarizeChange} from './diffSummary.ts';

export type EditorCtx = {
  slug: string; storyboard: Storyboard; update(fn: (sb: Storyboard) => Storyboard): void;
  detail: ProjectDetail; renderProps: RenderProps | null; stale: string[]; errors: string[];
  playerRef: React.RefObject<PlayerRef | null>; seekToScene(id: string): void;
  save: SaveState & {flush(): Promise<void>; retry(): Promise<void>; dirty: boolean};
  runPreview(): void; previewing: boolean; previewOk: boolean;
  undo(): void; redo(): void;
};

const Ctx = createContext<EditorCtx | null>(null);
export function useEditor(): EditorCtx {
  const c = useContext(Ctx);
  if (!c) throw new Error('useEditor must be used inside <EditorProvider>');
  return c;
}

type Preview = {renderProps: RenderProps | null; stale: string[]; errors: string[]; ok: boolean};

export function EditorProvider({slug, detail, children, sender}: {sender?: React.RefObject<{chatId:string|null}|null>; slug: string; detail: ProjectDetail; children: React.ReactNode}): React.JSX.Element {
  const draftKey = 'studio-pending-' + slug;
  const [draft] = useState(() => {
    try {
      const v = JSON.parse(sessionStorage.getItem(draftKey) || 'null');
      if (v && Array.isArray(v.base?.scenes) && Array.isArray(v.mine?.scenes) && Number.isFinite(v.mtime))
        return v as {base: Storyboard; mine: Storyboard; mtime: number};
    } catch { /* storage may be unavailable */ }
    return null;
  });
  const [storyboard, setStoryboard] = useState(draft?.mine ?? detail.storyboard.data);
  const [baseMtime, setBaseMtime] = useState(draft?.mtime ?? detail.storyboard.mtime);
  const baseRef = useRef(draft?.base ?? detail.storyboard.data);
  const [collision, compare] = useState<{local: Storyboard; remote: Storyboard; paths: string[]; server: Storyboard; mtime: number}>();
  useEffect(() => {
    try {
      if (baseRef.current === storyboard) sessionStorage.removeItem(draftKey);
      else sessionStorage.setItem(draftKey, JSON.stringify({base:baseRef.current,mine:storyboard,mtime:baseMtime}));
    } catch { /* saving to disk remains available */ }
  }, [draftKey,storyboard,baseMtime]);
  const [preview, setPreview] = useState<Preview>({renderProps: detail.renderProps, stale: detail.stale, errors: [], ok: true});
  const [inflight, setInflight] = useState(0);
  const playerRef = useRef<PlayerRef | null>(null);
  const seq = useRef(0);
  const {mutateAsync} = usePreview(slug);
  const busy = useChatBusy(slug) !== null;
  const hist = useRef(createHistory()).current; // the provider is keyed by slug in Editor.tsx, so history never crosses projects
  const sbRef = useRef(storyboard); // latest storyboard, readable synchronously
  const apply = useCallback((sb: Storyboard) => { sbRef.current = sb; setStoryboard(sb); }, []);
  // every local change is a history step; a burst on one field of one scene is a single step
  const update = useCallback((fn: (sb: Storyboard) => Storyboard) => {
    const before = sbRef.current, after = fn(before);
    if (after === before) return;
    hist.push(before, editKey(before, after));
    apply(after);
  }, [hist, apply]);
  const undo = useCallback(() => { const p = hist.undo(sbRef.current); if (p) apply(p); }, [hist, apply]);
  const redo = useCallback(() => { const n = hist.redo(sbRef.current); if (n) apply(n); }, [hist, apply]);

  const runPreview = useCallback(() => {
    const n = ++seq.current; // an older response that resolves late must not replace a newer one
    setInflight((c) => c + 1);
    mutateAsync().then(
      (r) => { if (n === seq.current) setPreview((p) => ({renderProps: r.renderProps ?? p.renderProps, stale: r.stale, errors: r.errors, ok: r.ok})); },
      (e: unknown) => { if (n === seq.current) toast({title: 'Không dựng được bản xem trước', description: e instanceof Error ? e.message : String(e), tone: 'error'}); },
    ).finally(() => setInflight((c) => c - 1));
  }, [mutateAsync]);

  function reconcile(server: Storyboard, mtime: number, merged: Storyboard) {
    baseRef.current = server;
    setBaseMtime(mtime);
    const identical = JSON.stringify(server) === JSON.stringify(merged);
    hist.push(server);
    apply(identical ? server : merged);
    compare(undefined);
    if (identical) runPreview();
  }
  const save = useAutosave<Storyboard>({
    value: storyboard, baseMtime, baseline:baseRef.current, paused:busy || !!collision,
    save: async (v, base) => (await api<{mtime: number}>(`/projects/${encodeURIComponent(slug)}/storyboard`, {method: 'PUT', body: {storyboard: v, baseMtime: base, chatId:sender?.current?.chatId}})).mtime,
    onSaved: (m,v) => { baseRef.current=v; setBaseMtime(m); runPreview(); },
    onConflict: (cur) => {
      const mine = mergeEdits(baseRef.current, sbRef.current, cur.data);
      if (!mine.conflicts.length) return reconcile(cur.data, cur.mtime, mine.value);
      const other = mergeEdits(baseRef.current, cur.data, sbRef.current);
      compare({server:cur.data, mtime:cur.mtime, paths:mine.conflicts, local:mine.value, remote:other.value});
    },
  });

  // adopt an external edit (refetch after a `changed` event), never an older copy over newer local edits
  useEffect(() => {
    if (collision || sbRef.current !== baseRef.current || !shouldAdopt({serverMtime: detail.storyboard.mtime, baseMtime, dirty: save.dirty, saving: save.state === 'saving'})) return;
    const before = sbRef.current, after = detail.storyboard.data;
    hist.push(before); // the external (AI) change is one undo step
    baseRef.current=after; apply(after); setBaseMtime(detail.storyboard.mtime); runPreview();
    const summary = summarizeChange(before, after);
    // undo only while the AI's storyboard is still the current one; later edits must not be reverted by this button
    if (summary) toast({group: `edit-${slug}`, title: summary, action: {label: 'Hoàn tác', onClick: () => {
      if (sbRef.current === after) undo();
      else toast({title: 'Đã có chỉnh sửa sau thay đổi của AI — dùng Ctrl+Z để quay lại từng bước'});
    }}});
  }, [collision, detail.storyboard, baseMtime, save.dirty, save.state, runPreview, hist, apply, undo, slug]);

  // CLI Prepare can finish after the storyboard update without an app job.
  // Adopt its new timings/audio directly, without writing render-props.json again.
  const previousProps = useRef(detail.renderProps);
  useEffect(() => {
    if (!detail.renderProps || previousProps.current === detail.renderProps) return;
    previousProps.current = detail.renderProps;
    if (detail.storyboard.mtime !== baseMtime || save.dirty || inflight) return;
    setPreview({renderProps: detail.renderProps, stale: detail.stale, errors: [], ok: true});
  }, [detail.renderProps, detail.stale, detail.storyboard.mtime, baseMtime, save.dirty, inflight]);

  // never prepared yet: build the first preview
  useEffect(() => { if (!detail.renderProps && storyboard.scenes.length) runPreview(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // voice / render for this project finished: timings and stale list changed
  const done = useDoneJobIds(slug);
  const seenDone = useRef<string | null>(null);
  useEffect(() => {
    const prev = seenDone.current?.split(',');
    seenDone.current = done;
    if (prev && done.split(',').some((id) => id && !prev.includes(id))) runPreview();
  }, [done, runPreview]);

  const seekToScene = useCallback((id: string) => {
    const t = sceneStart(preview.renderProps, id);
    if (t !== null && preview.renderProps) playerRef.current?.seekTo(Math.round(t * preview.renderProps.fps));
  }, [preview.renderProps]);

  const value = useMemo<EditorCtx>(() => ({
    slug, storyboard, update, undo, redo, detail, renderProps: preview.renderProps, stale: preview.stale, errors: preview.errors,
    playerRef, seekToScene, save, runPreview, previewing: inflight > 0, previewOk: preview.ok,
  }), [slug, storyboard, update, undo, redo, detail, preview, seekToScene, save, runPreview, inflight]);
  return <Ctx.Provider value={value}>{children}
    {collision && <Dialog open size="lg" title="Cùng sửa một nội dung" onOpenChange={()=>{}}
      footer={<>
        <Button onClick={()=>reconcile(collision.server,collision.mtime,collision.remote)}>Giữ bản trên máy</Button>
        <Button variant="primary" onClick={()=>reconcile(collision.server,collision.mtime,collision.local)}>Giữ bản của tôi</Button>
      </>}>
      <p>Các thay đổi ở vị trí khác đã được giữ lại. Chọn nội dung cho phần trùng nhau.</p>
      {collision.paths.map(path=><section key={path}><b>{path}</b>
        <p>Bản của tôi · {displayField(collision.local,path)}</p>
        <p>Bản trên máy · {displayField(collision.remote,path)}</p>
      </section>)}
    </Dialog>}
  </Ctx.Provider>;
}


function displayField(board: Storyboard, path: string) {
  let value: unknown = board;
  for (const key of path.split('.')) {
    if (Array.isArray(value)) value=key==='order'?value.map(row=>row.id):value.find(row=>row.id===key);
    else value=(value as Record<string,unknown> | undefined)?.[key];
  }
  return value===undefined?'Đã xoá':typeof value==='string'?value:JSON.stringify(value);
}
