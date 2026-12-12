import {lazy, memo, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState} from 'react';
import {useParams} from 'react-router';
import {useProject} from '../../api/hooks.ts';
import {FileText, Film, PanelRightClose, PanelRightOpen, RectangleHorizontal, RectangleVertical} from 'lucide-react';
import {useCapturedFrame} from '../../shell/ChatMedia.tsx';
import {useChatOpen, setChatOpen, useChatAutoSend, useChatInsert, useChatBusy} from '../../api/chat.ts';
import {useScript} from '../../api/script.ts';
import {Button, ErrorState, Segmented, Skeleton} from '../../ui/index.ts';
import {EditorProvider, useEditor} from './EditorContext.tsx';
import {ChatBody} from '../../shell/ChatBody.tsx';
import {ScriptPane} from './ScriptPane.tsx';
import {defaultPane, hasScript, type Pane} from './scriptView.ts';
import {Workflow} from './Workflow.tsx';
import {TopBar} from './TopBar.tsx';
import s from './Editor.module.css';

const PreviewPane = lazy(() => import('./PreviewPane.tsx'));
const EditorChat = memo(ChatBody);

// focus is somewhere that owns the key itself
const OWN_KEYS = 'input,textarea,select,[contenteditable],[role=slider],[role=menuitem],[role=option],[role=radio],[role=tab],[role=switch],[aria-roledescription=sortable],[role=dialog] *';
const OWN_SPACE = `${OWN_KEYS},button,a,summary,[role=button],[role=separator]`;
const DEFAULT_CHAT_SHARE = 0.3;
const PREVIEW_MIN = 320;

function useEditorKeys(): void {
  const {playerRef, undo, redo, slug} = useEditor();
  const busy = useChatBusy(slug) !== null;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target instanceof Element ? e.target : null;
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.defaultPrevented && !t?.closest('input,textarea,[contenteditable]')) {
        const k = e.key.toLowerCase();
        if (k === 'z' || k === 'y') { e.preventDefault(); if (!busy) (k === 'y' || e.shiftKey ? redo : undo)(); return; }
      }
      if (e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return;
      if (e.key === ' ' && !t?.closest(OWN_SPACE)) { e.preventDefault(); playerRef.current?.toggle(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [playerRef, undo, redo, busy]);
}

function EmptyPreview({needsReview, onReview}: {needsReview: boolean; onReview(): void}) {
  return (
    <section className={s.emptyPreview} aria-label="Xem trước">
      <div className={s.empty}>
        <Film size={32} aria-hidden />
        <h2>Chưa có cảnh nào</h2>
        {needsReview ? <>
          <p>Hoàn tất và duyệt kịch bản để bắt đầu dựng video.</p>
          <Button variant="ghost" onClick={onReview}>Xem kịch bản</Button>
        </> : <p>Nhắn trợ lý trong khung chat để dựng cảnh đầu tiên.</p>}
      </div>
    </section>
  );
}

function EditorBody(): React.JSX.Element {
  useEditorKeys();
  const {detail, renderProps, slug, storyboard, playerRef} = useEditor();
  const script = useScript(slug);
  const withScript = hasScript(script.data);
  const [picked, setPicked] = useState<Pane | null>(null);
  const pane = picked ?? defaultPane(script.data, storyboard.scenes.length);
  const [narrow, setNarrow] = useState(() => matchMedia('(max-width: 850px)').matches);
  const [mobileChat, setMobileChat] = useState(false);
  const [line, setLine] = useState<{id: string}>();
  const [scene, setScene] = useState<{id: string}>();
  const switchPane = useCallback((next: Pane) => {
    setPicked(next);
    setMobileChat(false);
    setScene(undefined);
  }, []);
  const workflow = useMemo(() => <Workflow jump={(next, id) => {
    switchPane(next);
    if (id && next === 'script') setLine({id});
    if (id && next === 'video') setScene({id});
  }} />, [switchPane]);
  const visible = !narrow || mobileChat;
  const chatRef = useRef<HTMLElement>(null);
  const open = useChatOpen();
  const pending = useChatInsert();
  const auto = useChatAutoSend();
  const capture = useCapturedFrame();
  useEffect(() => {
    const mq = matchMedia('(max-width: 850px)');
    const change = () => setNarrow(mq.matches);
    mq.addEventListener('change', change);
    return () => mq.removeEventListener('change', change);
  }, []);
  useEffect(() => {
    if (narrow && (open || pending || auto || capture)) setMobileChat(true);
    if (visible && open) {
      chatRef.current?.querySelector('textarea')?.focus();
      setChatOpen(false);
    }
  }, [open, pending, auto, capture, visible, narrow]);
  const lastFrame = useRef(0);
  const workRef = useRef<HTMLDivElement>(null);
  const drag = useRef({x: 0, width: 0});
  const [workWidth, setWorkWidth] = useState(0);
  const [chatShare, setChatShare] = useState(DEFAULT_CHAT_SHARE);
  useLayoutEffect(() => {
    const work = workRef.current;
    if (!work) return;
    const measure = () => setWorkWidth(work.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(work);
    return () => observer.disconnect();
  }, []);
  const minWidth = Math.min(318, Math.round(workWidth * DEFAULT_CHAT_SHARE));
  const maxWidth = Math.max(minWidth, workWidth - PREVIEW_MIN);
  const clampWidth = (width: number) => Math.round(Math.max(minWidth, Math.min(maxWidth, width)));
  const chatWidth = clampWidth(workWidth * chatShare);
  const resizeChat = (width: number) => {
    if (workWidth) setChatShare(clampWidth(width) / workWidth);
  };
  const {width, height} = renderProps ?? detail.size;
  const ratio = width > 0 && height > 0 ? width / height : 9 / 16;
  useEffect(() => {
    if (narrow && mobileChat) playerRef.current?.pause();
  }, [narrow, mobileChat, playerRef]);
  const Format = ratio < 1 ? RectangleVertical : RectangleHorizontal;
  return (
    <div className={s.root}>
      <TopBar />
      <div ref={workRef} className={s.work} data-closed={!visible || undefined}
        style={{'--chat-width': `${chatWidth}px`} as React.CSSProperties}>
        <div className={s.center} inert={narrow && mobileChat}>
          <div className={s.bar}>
            {withScript ? (
              <Segmented className={s.paneSwitch} size="sm" aria-label="Phần đang xem" value={pane} onChange={(v) => switchPane(v as Pane)}
                options={[{value: 'script', icon: <FileText size={16} />, label: 'Kịch bản'}, {value: 'video', icon: <Film size={16} />, label: 'Video'}]} />
            ) : <b>Xem trước</b>}
            <span className={s.format}><Format size={16} />{width} × {height}{storyboard.scenes.length > 0 && ` · ${storyboard.scenes.length} cảnh`}</span>
            {narrow && <Button variant="ghost" size="sm" aria-controls="editor-chat" aria-expanded={visible}
              icon={<PanelRightOpen size={17} />} onClick={() => setChatOpen(true)}>Mở chat</Button>}
          </div>
          {/* until the script answer arrives nothing is shown, so the view does not start on the video and jump to the script */}
          <div className={s.pane} data-pane={pane}>{script.isPending ? <Skeleton width="100%" height="100%" radius={18} /> : <>
            {withScript && <div className={s.document} hidden={pane !== 'script'}><ScriptPane slug={slug} line={line} /></div>}
            {pane === 'video' && (storyboard.scenes.length ? (
              <Suspense fallback={<Skeleton width="100%" height="100%" />}>
                <PreviewPane lastPosition={lastFrame} jump={scene} />
              </Suspense>
            ) : (
              <EmptyPreview needsReview={withScript && !script.data?.check?.approved} onReview={() => switchPane('script')} />
            ))}
          </>}</div>
        </div>
        <aside ref={chatRef} inert={!visible} id="editor-chat" className={s.chat} data-chat-docked aria-label="Chat">
          <div className={s.splitter} role="separator" tabIndex={0} aria-label="Đổi độ rộng chat"
            aria-controls="editor-chat" aria-orientation="vertical"
            title="Kéo để đổi độ rộng, nhấp đúp để về 70/30"
            onDoubleClick={() => setChatShare(DEFAULT_CHAT_SHARE)}
            aria-valuemin={minWidth} aria-valuemax={maxWidth} aria-valuenow={chatWidth}
            onPointerDown={(e) => {
              if (!e.isPrimary || e.button !== 0) return;
              e.currentTarget.setPointerCapture(e.pointerId);
              drag.current = {x: e.clientX, width: chatWidth};
            }}
            onPointerMove={(e) => {
              if (e.currentTarget.hasPointerCapture(e.pointerId)) resizeChat(drag.current.width + drag.current.x - e.clientX);
            }}
            onKeyDown={(e) => {
              switch (e.key) {
                case 'ArrowLeft': resizeChat(chatWidth + 24); break;
                case 'ArrowRight': resizeChat(chatWidth - 24); break;
                case 'Enter': setChatShare(DEFAULT_CHAT_SHARE); break;
                case 'Home': resizeChat(minWidth); break;
                case 'End': resizeChat(maxWidth); break;
                default: return;
              }
              e.preventDefault();
            }}
          />
          {narrow && <Button size="sm" variant="ghost" icon={<PanelRightClose size={16} />} onClick={() => setMobileChat(false)}>Về {pane === 'script' ? 'kịch bản' : 'video'}</Button>}
          <EditorChat workflow={workflow} active={visible} autoFocus={false} onPane={withScript ? switchPane : undefined} />
        </aside>
      </div>
    </div>
  );
}

export function EditorScreen(): React.JSX.Element {
  const {slug = ''} = useParams();
  const q = useProject(slug);
  if (q.isError) return <div className={s.state}><ErrorState title="Không tải được dự án" error={q.error} onRetry={() => void q.refetch()} /></div>;
  if (!q.data) {
    return (
      <div className={s.root} aria-busy>
        <div className={s.top}><Skeleton height={40} /></div>
        <div className={s.work}>
          <div className={s.center}><div className={s.pane}><Skeleton width="100%" height="100%" radius={18} /></div></div>
          <div className={s.chat}><Skeleton height={400} radius={14} /></div>
        </div>
      </div>
    );
  }
  return <EditorProvider key={slug} slug={slug} detail={q.data}><EditorBody /></EditorProvider>;
}
