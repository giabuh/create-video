import {memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState} from 'react';
import {useNavigate, useParams, useSearchParams} from 'react-router';
import {useProject} from '../../api/hooks.ts';
import {Film, PanelRightClose} from 'lucide-react';
import {useCapturedFrame} from '../../shell/ChatMedia.tsx';
import {useChatOpen, setChatOpen, useChatInsert} from '../../api/chat.ts';
import {useScript} from '../../api/script.ts';
import {Button, ErrorState, Skeleton} from '../../ui/index.ts';
import {EditorProvider, useEditor} from './EditorContext.tsx';
import {ChatBody, type ProjectSender} from '../../shell/ChatBody.tsx';
import {ScriptPane} from './ScriptPane.tsx';
import {defaultStage, hasScript, type Pane} from './scriptView.ts';
import {type VariantActions,VariantWorkspace, useVariants, variantLabel} from './Variants.tsx';
import {StageBar, ReviewStage, ExportStage} from './StageBar.tsx';
import {MediaStage} from './MediaStage.tsx';
import {FeedbackProvider, Decisions, useFeedback} from './Feedback.tsx';
import {TopBar} from './TopBar.tsx';
import s from './Editor.module.css';

import PreviewPane from './PreviewPane.tsx';
const EditorChat = memo(ChatBody);

// focus is somewhere that owns the key itself
const OWN_KEYS = 'input,textarea,select,[contenteditable],[role=slider],[role=menuitem],[role=option],[role=radio],[role=tab],[role=switch],[aria-roledescription=sortable],[role=dialog] *';
const OWN_SPACE = `${OWN_KEYS},button,a,summary,[role=button],[role=separator]`;
const DEFAULT_CHAT_SHARE = 0.25;
const PREVIEW_MIN = 320;

function useEditorKeys(overview:boolean): void {
  const {playerRef, undo, redo} = useEditor();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (overview) return;
      const t = e.target instanceof Element ? e.target : null;
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.defaultPrevented && !t?.closest('input,textarea,[contenteditable]')) {
        const k = e.key.toLowerCase();
        if (k === 'z' || k === 'y') { e.preventDefault(); if (!t?.closest('[role=dialog]')) (k === 'y' || e.shiftKey ? redo : undo)(); return; }
      }
      if (e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return;
      if (e.key === ' ' && !t?.closest(OWN_SPACE)) { e.preventDefault(); playerRef.current?.toggle(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [playerRef, undo, redo,overview]);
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

function EditorBody({sender}:{sender:React.MutableRefObject<ProjectSender|null>}): React.JSX.Element {
  const [params]=useSearchParams();
  const nav=useNavigate();
  const overview=params.get('overview')==='1';
  useEditorKeys(overview);
  const {slug, storyboard, playerRef} = useEditor();
  const variants=useVariants(slug,overview);
  const group=variants.data;
  const variantActions=useRef<VariantActions|null>(null);
  const requestVariant = useCallback<VariantActions['request']>(
    (text, clear, files) => variantActions.current?.request(text, clear, files) ?? false, [],
  );
  const variantNames = useMemo(() => group && group.variants.length > 1
    ? Object.fromEntries(group.variants.map(v => [v.slug, variantLabel(group, v)]))
    : undefined, [group]);
  const script = useScript(slug);
  const withScript = hasScript(script.data);
  const {state}=useFeedback();
  const suggested = defaultStage(script.data, storyboard.scenes.length, state);
  const [picked,setPicked]=useState<number|null>(null);
  const stage=picked??suggested;
  const pane:Pane=stage<=2?'script':'video';
  const [collapsed,collapse]=useState(false);
  const [narrow, setNarrow] = useState(() => matchMedia('(max-width: 850px)').matches);
  const [mobileChat, setMobileChat] = useState(false);
  const [line, setLine] = useState<{id: string}>();
  const [scene, setScene] = useState<{id: string}>();
  const navigate=useCallback((next:number)=>{
    setPicked(next===suggested?null:next);
    setMobileChat(false);setScene(undefined);
  },[suggested]);
  useEffect(()=>{
    if(picked===suggested)setPicked(null);
  },[suggested,picked]);
  const switchPane=useCallback((next:Pane)=>navigate(next==='script'?2:4),[navigate]);
  const jump=useCallback((next:Pane,id?:string)=>{
    if(overview)void nav("/p/"+slug);
    switchPane(next);
    if(id&&next==='script')setLine({id});
    if(id&&next==='video')setScene({id});
  },[switchPane,overview,nav,slug]);
  const visible=narrow?mobileChat:!collapsed;
  const chatRef = useRef<HTMLElement>(null);
  const open = useChatOpen();
  const pending = useChatInsert();
  const capture = useCapturedFrame();
  useEffect(() => {
    const mq = matchMedia('(max-width: 850px)');
    const change = () => setNarrow(mq.matches);
    mq.addEventListener('change', change);
    return () => mq.removeEventListener('change', change);
  }, []);
  useEffect(() => {
    if (open || pending || capture) { if(narrow)setMobileChat(true);else collapse(false); }
    if (visible && open) {
      chatRef.current?.querySelector('textarea')?.focus();
      setChatOpen(false);
    }
  }, [open, pending, capture, visible, narrow]);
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
  }, [variants.isPending]);
  const minWidth = Math.min(304, Math.max(0,workWidth-PREVIEW_MIN));
  const maxWidth = Math.max(minWidth, workWidth - PREVIEW_MIN);
  const clampWidth = (width: number) => Math.round(Math.max(minWidth, Math.min(maxWidth, width)));
  const chatWidth = clampWidth(workWidth * chatShare);
  const resizeChat = (width: number) => {
    if (workWidth) setChatShare(clampWidth(width) / workWidth);
  };
  useEffect(() => {
    if (narrow && mobileChat) playerRef.current?.pause();
  }, [narrow, mobileChat, playerRef]);

  const editor=<>
          <StageBar stage={stage} navigate={navigate} jump={jump}/>
          <Decisions slug={slug}/>
          {/* until the script answer arrives nothing is shown, so the view does not start on the video and jump to the script */}
          <div className={s.pane} data-pane={pane}>{script.isPending ? <Skeleton width="100%" height="100%" radius={18} /> : <>
            {withScript && <div className={s.document} hidden={pane !== 'script'}><ScriptPane slug={slug} line={line} idea={stage===1} navigate={navigate}/></div>}
            {!withScript&&stage<=2&&<section className={s.emptyPreview}><div className={s.empty}>
              <h2>Dự án chưa có kịch bản riêng</h2>
              <p>Bạn có thể nhờ trợ lý tạo kịch bản từ các cảnh hiện có. Giữ nguyên bản dựng cho đến khi bạn duyệt.</p>
              <Button onClick={()=>navigate(4)}>Xem bản dựng</Button>
            </div></section>}
            {stage===3&&<MediaStage navigate={navigate}/>}
            {stage===5&&<ReviewStage jump={jump} navigate={navigate}/>}
            {stage===6&&<ExportStage navigate={navigate}/>}
            {stage===4&& (storyboard.scenes.length ? (
              <PreviewPane lastPosition={lastFrame} jump={scene} />
            ) : (
              <EmptyPreview needsReview={withScript && !script.data?.check?.approved} onReview={() => navigate(suggested)} />
            ))}
          </>}</div>
  </>;
  if (variants.isPending) return <Skeleton width="100%" height={44}/>;
  return (
    <div className={s.root}>
      <TopBar project={group?.root} overview={overview} stage={stage} chatVisible={visible} onChat={()=>visible?(narrow?setMobileChat(false):collapse(true)):setChatOpen(true)} />
      <div ref={workRef} className={s.work} data-closed={!visible || undefined}
        style={{'--chat-width': `${chatWidth}px`} as React.CSSProperties}>
        <div className={s.center} inert={narrow && mobileChat}>
          {group?<VariantWorkspace actions={variantActions} group={group} sender={sender} overview={overview}>{editor}</VariantWorkspace>:<>
          <Button size="sm" onClick={()=>void variants.refetch()}>Không tải được biến thể · Thử lại</Button>{editor}</>}
        </div>
        <aside ref={chatRef} inert={!visible} id="editor-chat" className={s.chat} data-chat-docked aria-label="Chat">
          <div className={s.splitter} role="separator" tabIndex={0} aria-label="Đổi độ rộng chat"
            aria-controls="editor-chat" aria-orientation="vertical"
            title="Kéo để đổi độ rộng, nhấp đúp để về 75/25"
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
          {narrow && <Button size="sm" variant="ghost" icon={<PanelRightClose size={16} />} onClick={() => setMobileChat(false)}>Về {overview?'tổng quan':pane === 'script' ? 'kịch bản' : 'video'}</Button>}
          <EditorChat onVariantRequest={requestVariant} sender={sender} projectRoot={group?.root} overview={overview}
           variantNames={variantNames} active={visible} autoFocus={false} onPane={jump} />
        </aside>
      </div>
    </div>
  );
}

export function EditorScreen(): React.JSX.Element {
  const {slug = ''} = useParams();
  const q = useProject(slug);
  const sender=useRef<ProjectSender|null>(null);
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
  return <EditorProvider sender={sender} key={slug} slug={slug} detail={q.data}><FeedbackProvider slug={slug} sender={sender}><EditorBody sender={sender}/></FeedbackProvider></EditorProvider>;
}
