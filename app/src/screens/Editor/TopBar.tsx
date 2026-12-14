import {memo, useEffect, useMemo, useRef, useState} from 'react';
import {useQueryClient} from '@tanstack/react-query';
import {needsFrameReview} from '../../../shared/workspace.ts';
import {Link, useNavigate} from 'react-router';
import {AudioLines, PanelRightClose, PanelRightOpen, Clapperboard, Film, MoreVertical, Upload} from 'lucide-react';
import {isLive, useDoneJobIds, useJobs, useWorkerStatus} from '../../api/events.ts';
import {qk, useMusic, useSceneTemplates, useStartRender, useStartVoice, useVoices} from '../../api/hooks.ts';
import {Button, Dialog, DropdownMenu, IconButton, ProgressBar, Select, fmtPct, toast} from '../../ui/index.ts';
import {ProjectHistory} from './ProjectHistory.tsx';
import {NoteButton, useFeedback} from './Feedback.tsx';
import {useChatBusy} from '../../api/chat.ts';
import {useScript} from '../../api/script.ts';
import {useEditor, type EditorCtx} from './EditorContext.tsx';
import {pendingUsed, usesVideoStyle} from './sceneTemplateUse.ts';
import {DeleteProjectDialog} from '../Projects/DeleteProjectDialog.tsx';
import s from './TopBar.module.css';

const NO_MUSIC = 'none'; // track files always have an extension, so no clash

function useVoiceAction(): {loading: boolean; label: string; start(): void; disabled: boolean} {
  const {slug, save} = useEditor();
  const jobs = useJobs();
  const worker = useWorkerStatus();
  const mut = useStartVoice(slug);
  const job = jobs.find((j) => j.kind === 'voice' && j.project === slug && isLive(j));
  const busyRender = jobs.some((j) => j.kind === 'render' && j.project === slug && isLive(j));
  const loading = mut.isPending || !!job;
  const warm = worker.state !== 'ready' && (job?.progress ?? null) === null;
  const count = /\d+\s*\/\s*\d+/.exec(job?.step ?? '')?.[0].replace(/\s/g, '');
  const label = warm ? 'Đang nạp model giọng…' : `Đang tạo giọng…${count ? ` ${count}` : ''}`;
  const start = () => {
    void save.flush().then(() => mut.mutateAsync()).catch((e: unknown) => toast({title: 'Không tạo được giọng', description: e instanceof Error ? e.message : String(e), tone: 'error'}));
  };
  return {loading, label, start, disabled: busyRender};
}

const AudioPicks = memo(function AudioPicks({voice, musicFile, voiceDisabled, musicDisabled, update}: {
  voice?: string | null; musicFile?: string; voiceDisabled: boolean; musicDisabled: boolean; update: EditorCtx['update'];
}) {
  const voices = useVoices();
  const music = useMusic();
  // this video only: the new voice makes every spoken scene stale, so the next "Tạo giọng"/Render re-synthesizes
  const curVoice = voice ?? voices.data?.find((v) => v.isDefault)?.name ?? null;
  const voicePick = (
    <div className={s.voice}><Select size="sm" aria-label="Giọng đọc của video" value={curVoice} disabled={voiceDisabled}
      options={Array.from(new Set([...(voices.data ?? []).map((v) => v.name), ...(curVoice ? [curVoice] : [])])).map((v) => ({value: v, label: `Giọng: ${v}`}))}
      onChange={(v) => update((sb) => ({...sb, voice: v}))} /></div>
  );
  // no `music` in the storyboard = no music (config.json has no default track)
  const curMusic = musicFile ?? NO_MUSIC;
  const musicPick = (
    <div className={s.voice}><Select size="sm" aria-label="Nhạc nền của video" value={curMusic} disabled={musicDisabled}
      options={[{value: NO_MUSIC, label: 'Nhạc: không'}, ...Array.from(new Set([...(music.data ?? []).map((f) => f.name), ...(curMusic !== NO_MUSIC ? [curMusic] : [])])).map((f) => ({value: f, label: `Nhạc: ${f.replace(/\.[^.]+$/, '')}`}))]}
      onChange={(v) => update((sb) => {
        const {music: old, ...rest} = sb;
        return v === NO_MUSIC ? rest : {...rest, music: {...(old ?? {}), file: v, syncBeats: true, offset: 0}};
      })} /></div>
  );

  return <>{voicePick}{musicPick}</>;
});

export const TopBar = memo(function TopBar({stage,chatVisible,onChat,project,overview}:{project?:string;overview?:boolean;stage:number;chatVisible:boolean;onChat():void}): React.JSX.Element {
  const {slug, detail, stale, save, storyboard, update} = useEditor();
  const nav = useNavigate();
  const jobs = useJobs();
  const voice = useVoiceAction();
  const startRender = useStartRender(slug);
  const [confirm, setConfirm] = useState(false);
  const [askDelete, setAskDelete] = useState(false);
  const deleting = !!detail.meta.deleting || jobs.some((j) => j.kind === 'delete-project' && j.project === slug && isLive(j));
  // only a delete job this Editor saw queued/running counts: a stale finished job must not redirect a re-created slug
  const seenDel = useRef(new Set<string>());
  useEffect(() => {
    for (const j of jobs) {
      if (j.kind !== 'delete-project' || j.project !== slug) continue;
      if (isLive(j)) seenDel.current.add(j.id);
      else if (j.state === 'done' && seenDel.current.has(j.id)) void nav('/');
    }
  }, [jobs, slug, nav]);
  const renderJob = jobs.find((j) => j.kind === 'render' && j.project === slug && isLive(j));
  const busy=!!useChatBusy(slug);
  const {state}=useFeedback();
  const script=useScript(slug).data;
  const gated=!!script?.script&&!script.check?.approved||!!script?.broken||state.paused||!!state.decisions.length||
    needsFrameReview(state, script?.check?.hash);
  const noScenes = !storyboard.scenes.length||gated||busy||save.dirty;
  const voiceTitle = stale.length ? `${stale.length} cảnh chưa tạo giọng (${stale.join(', ')})` : undefined;
  const voiceBusy = voice.loading || deleting;
  const rendering = startRender.isPending || !!renderJob || deleting;

  const doRender = () => {
    setConfirm(false);
    void save.flush().then(() => startRender.mutateAsync()).catch((e: unknown) => toast({title: 'Không bắt đầu được render', description: e instanceof Error ? e.message : String(e), tone: 'error'}));
  };
  // export accepts the pending scene templates the video uses: the creator sees which ones first
  const library = useSceneTemplates(usesVideoStyle(storyboard)).data;
  const fresh = useMemo(() => pendingUsed(storyboard, library?.templates ?? []), [storyboard, library]);
  const ask = () => (stale.length || fresh.length ? setConfirm(true) : doRender());
  // a finished render may have accepted them: re-read the library so "Mẫu mới" does not linger
  const qc = useQueryClient();
  const done = useDoneJobIds(slug);
  const seenDone = useRef(done);
  useEffect(() => {
    if (seenDone.current === done) return;
    seenDone.current = done;
    void qc.invalidateQueries({queryKey: qk.sceneTemplates});
  }, [done, qc]);
  const openVersions = () => void nav(`/p/${encodeURIComponent(slug)}/renders`, {viewTransition: true});
  const saveChip = save.state === 'error'
    ? <span className={s.save} role="status">Lỗi lưu — <Button size="sm" onClick={() => void save.retry()}>Thử lại</Button></span>
    : save.state === 'saving' || save.dirty ? <span className={s.save} role="status">{busy?"Chờ AI xong để lưu…":"Đang lưu…"}</span>
    : save.state === 'saved' ? <span className={s.save} role="status">Đã lưu</span> : null;
  const progress = (startRender.isPending || renderJob) && (
    <div className={s.progress} role="status">
      <span>{renderJob ? (renderJob.state === 'queued' ? 'Đang chờ render' : 'Đang render') : 'Đang gửi yêu cầu render…'}</span>
      <ProgressBar value={renderJob?.progress ?? null} size="sm" label="Tiến độ render" />
      {renderJob?.progress != null && <strong>{fmtPct(renderJob.progress)}</strong>}
    </div>
  );

  return (
    <header className={s.top}>
      <div className={s.identity}>
        <nav className={s.crumb} aria-label="Đường dẫn"><Link to="/projects" viewTransition>Dự án</Link><span aria-hidden>/</span><b title={project??slug}>{project??slug}</b></nav>
        {saveChip}
      </div>
      <div className={s.quick}>
        {!overview&&<><NoteButton/><ProjectHistory slug={slug} disabled={save.dirty||save.state==='saving'||busy}/></>}
        <IconButton size="sm" label={chatVisible?'Ẩn chat':'Mở chat'} onClick={onChat} icon={chatVisible?<PanelRightClose size={18}/>:<PanelRightOpen size={18}/>}/>
      </div>
      {!overview&&<>
      {stage===4&&<AudioPicks voice={storyboard.voice} musicFile={storyboard.music?.file} voiceDisabled={voiceBusy || rendering} musicDisabled={rendering} update={update} />}
      <div className={s.compactActions}>
        <DropdownMenu align="end" trigger={<Button variant="primary" icon={<Upload size={16} aria-hidden />}>Xuất video</Button>} items={[
          {label: 'Render', icon: <Film size={16} aria-hidden />, disabled: noScenes || voiceBusy || rendering, onSelect: ask},
          {label: `Bản render (${detail.versions.length})`, icon: <Clapperboard size={16} aria-hidden />, onSelect: openVersions},
          'separator',
          {label: voiceBusy ? voice.label : stale.length ? `Tạo giọng (${stale.length})` : 'Tạo giọng', icon: <AudioLines size={16} aria-hidden />, disabled: noScenes || voiceBusy || rendering || voice.disabled, onSelect: voice.start},
          'separator',
          {label: 'Xoá dự án', danger: true, onSelect: () => setAskDelete(true)},
        ]} />
      </div>
      <div className={s.actions} data-writing={stage<4||undefined}>
        <Button size="sm" title={voiceTitle} icon={<AudioLines size={16} aria-hidden />} loading={voiceBusy} loadingText={voiceBusy ? voice.label : undefined} disabled={noScenes || rendering || voice.disabled} onClick={voice.start}>Tạo giọng{voiceTitle && <span className={s.count} aria-hidden>{stale.length}</span>}</Button>
        <Button size="sm" variant="ghost" icon={<Clapperboard size={16} aria-hidden />} onClick={openVersions}>Bản render ({detail.versions.length})</Button>
        <Button size="sm" variant="primary" icon={<Film size={16} aria-hidden />} disabled={noScenes || voiceBusy || rendering} loading={startRender.isPending} onClick={ask}>Render</Button>
        <DropdownMenu align="end" trigger={<IconButton label="Thêm" icon={<MoreVertical size={18} aria-hidden />} />}
          items={[{label: 'Xoá dự án', danger: true, onSelect: () => setAskDelete(true)}]} />
      </div>
      </>}
      {progress}
      {deleting && <div className={s.banner} role="alert">Dự án đang được xoá</div>}
      {askDelete && <DeleteProjectDialog slug={slug} open={askDelete} onOpenChange={setAskDelete} />}
      <Dialog open={confirm} onOpenChange={(o) => { if (!o) setConfirm(false); }} size="sm"
        title={stale.length ? 'Tạo giọng trước khi render?' : 'Render với mẫu cảnh mới?'}
        description={stale.length ? `Hệ thống sẽ tạo giọng cho ${stale.length} cảnh rồi xuất một bản video mới. Mở Bản render để xem video sau khi hoàn tất.` : `Video này dùng ${fresh.length} mẫu cảnh mới.`}
        footer={<>
          <Button variant="ghost" onClick={() => setConfirm(false)}>Huỷ</Button>
          <Button variant="primary" onClick={doRender}>{stale.length ? 'Tạo giọng và render' : 'Render'}</Button>
        </>}>
        {fresh.length > 0 && (
          <div className={s.fresh}>
            <p>{stale.length ? `Video này dùng ${fresh.length} mẫu cảnh mới. ` : ''}Khi render xong, các mẫu này được duyệt vào thư viện để dùng cho những video sau:</p>
            <ul>{fresh.map((t) => <li key={t.id}>{t.title}</li>)}</ul>
            <p className={s.freshHint}>Chưa ưng mẫu nào? Bấm Huỷ, mở cảnh dùng mẫu đó rồi bấm “Loại mẫu này”.</p>
          </div>
        )}
      </Dialog>
    </header>
  );
});
