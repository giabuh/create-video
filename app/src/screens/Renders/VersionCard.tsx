import {useEffect, useRef, useState} from 'react';
import {Check, Expand, Volume2, VolumeX, HardDrive, Pause, Play, FolderOpen, Trash2} from 'lucide-react';
import type {Job, VersionInfo, VideoSize} from '../../../shared/types.ts';
import {Button, fmtTime, Chip, IconButton, ProgressBar, Slider, Tooltip, fmtBytes, fmtPct} from '../../ui/index.ts';
import type {DriveRow} from './driveRow.ts';
import s from './Renders.module.css';

const QUALITY = {draft: 'Nháp 0,5×'} as const;

export function VersionCard({v, size, register, row, onApprove, onRetry, onCancel, onDelete, onOpenFolder}: {
  v: VersionInfo; size: VideoSize; register(name: string, el: HTMLVideoElement | null): void; row: DriveRow; onApprove(): void; onRetry(): void; onCancel?(job: Job): void; onDelete(): void; onOpenFolder(): void;
}): React.JSX.Element {
  const p = v.published;
  const blocked = v.approved && p?.state !== 'done';
  const ref = useRef<HTMLVideoElement>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [muted, setMuted] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [t, setT] = useState(0);
  const [dur, setDur] = useState(0);
  const [dimensions, setDimensions] = useState<VideoSize | null>(null);
  const {width, height} = dimensions ?? size;
  useEffect(() => { register(v.name, ref.current); return () => register(v.name, null); }, [v.name, register]);
  const toggle = () => { const el = ref.current; if (el) { if (el.paused) void el.play().catch(() => {}); else el.pause(); } };

  const fullscreen = async () => {
    const viewer = ref.current?.closest('div[data-viewer]');
    if (!viewer) return;
    if (document.fullscreenElement) await document.exitFullscreen();
    else if (viewer.requestFullscreen) await viewer.requestFullscreen();
    else (ref.current as HTMLVideoElement & {webkitEnterFullscreen?(): void}).webkitEnterFullscreen?.();
  };

  return (
    <article className={`${s.card} ${s.version}`} aria-label={v.name}>
      <div className={`${s.row} ${s.head}`}>
        <h2 className={s.name}>{v.name}</h2>
        {v.approved && <Chip tone="success">Đã duyệt</Chip>}
        {v.kind === 'draft' && <Chip>{QUALITY.draft}</Chip>}
      </div>
      <div className={s.viewer} data-playing={playing} data-viewer>
        <div className={s.stage}>
          <div className={s.frame} style={{'--ar': width / height} as React.CSSProperties}>
            <video ref={ref} src={`/${v.file}`} preload="metadata" playsInline muted={muted} onClick={toggle}
              onLoadedMetadata={({currentTarget: video}) => {
                setDur(video.duration);
                if (video.videoWidth && video.videoHeight) setDimensions({width: video.videoWidth, height: video.videoHeight});
                setState('ready');
              }}
              onError={() => setState('error')}
              onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)}
              onTimeUpdate={(e) => setT(e.currentTarget.currentTime)} />
            {state === 'loading' && <div className={s.shimmer} aria-hidden />}
            {state === 'error' && <div className={s.missing}><b>{v.name}</b><span>Không mở được file video</span></div>}
          </div>
        </div>
        <div className={s.ctrl}>
          <IconButton label={`${playing ? 'Tạm dừng' : 'Phát'} ${v.name}`} icon={playing ? <Pause size={18} /> : <Play size={18} />} disabled={state !== 'ready'} onClick={toggle} />
          <Slider aria-label={`Tua ${v.name}`} min={0} max={dur || 1} step={0.05} value={t} format={fmtTime} disabled={state !== 'ready'}
            onChange={(x) => { if (ref.current) ref.current.currentTime = x; setT(x); }} />
          <span className={s.time}>{fmtTime(t)} / {state === 'ready' ? fmtTime(dur) : '–:––'}</span>
          <IconButton size="sm" label={muted ? 'Bật tiếng' : 'Tắt tiếng'} icon={muted ? <VolumeX size={17} /> : <Volume2 size={17} />} onClick={() => setMuted(!muted)} />
          <IconButton size="sm" label="Bật hoặc thoát toàn màn hình" icon={<Expand size={17} />} disabled={state !== 'ready'} onClick={() => void fullscreen()} />
        </div>
      </div>
      <div className={s.info}>
        <DriveStatusRow row={row} approved={v.approved} onRetry={onRetry} onCancel={onCancel} />
        <div className={s.actions}>
          {v.kind === 'draft' ? <span className={s.muted}>Bản nháp cũ không hỗ trợ duyệt</span>
            : <Button variant={v.approved ? 'secondary' : 'primary'} icon={<Check size={18} />} disabled={v.approved} onClick={onApprove}>{v.approved ? 'Đã duyệt' : 'Duyệt bản này'}</Button>}
          <IconButton label="Mở thư mục chứa file" variant="secondary" icon={<FolderOpen size={18} />} onClick={onOpenFolder} />
          <IconButton label={blocked ? 'Đẩy lên Drive trước khi xoá' : 'Xoá bản này'} variant="secondary" icon={<Trash2 size={18} />} disabled={blocked} onClick={onDelete} />
        </div>
        <dl className={s.meta}>
          <dt>Ngày tạo</dt><dd>{new Date(v.mtime).toLocaleString('vi-VN', {dateStyle: 'short', timeStyle: 'short'})}</dd>
          <dt>Độ phân giải</dt><dd>{dimensions ? `${width} × ${height}` : '—'}</dd>
          <dt>Dung lượng</dt><dd>{fmtBytes(v.bytes)}</dd>
          <dt>Bản lưu storyboard</dt><dd>{v.hasSnapshot ? 'Có' : 'Không'}</dd>
        </dl>
      </div>
    </article>
  );
}

function DriveStatusRow({row, approved, onRetry, onCancel}: {row: DriveRow; approved: boolean; onRetry(): void; onCancel?(job: Job): void}): React.JSX.Element {
  const retry = (label: string) => <Button onClick={onRetry}>{label}</Button>;
  let line: React.ReactNode; let extra: React.ReactNode = null;
  switch (row.kind) {
    case 'local': line = <><Chip icon={<HardDrive size={14} aria-hidden />}>Chỉ trên máy</Chip>{approved && retry('Đẩy lên Drive')}</>; break;
    case 'checking': line = <><Chip>Đã lên Drive · đang kiểm tra…</Chip><span className={s.fname} title={row.name}>{row.name}</span></>; break; // show the record at once; Drive can take seconds to answer
    case 'ok': line = <><Chip tone="success">{row.verified ? 'Có trên Drive ✓' : 'Đã đẩy lên Drive'}</Chip><span className={s.fname} title={row.name}>{row.name}</span></>; break;
    case 'bad': line = <><Chip tone="danger">Không thấy trên Drive</Chip>{retry('Đẩy lại')}</>; break;
    case 'failed': line = <><Tooltip content={row.error}><span className={s.err}>{row.error}</span></Tooltip>{retry('Thử lại')}</>; break;
    case 'deleting': line = <span className={s.muted}>{row.job.step || 'Đang xoá trên Drive…'}</span>; extra = <ProgressBar size="sm" value={row.job.progress} tone="danger" label="Đang xoá trên Drive" />; break;
    case 'uploading': {
      const j = row.job;
      line = <><span className={s.muted}>{j?.step || 'Đang tải lên Drive…'}{j?.progress != null ? ` · ${fmtPct(j.progress)}` : ''}</span>{j?.cancellable && onCancel && <Button variant="ghost" onClick={() => onCancel(j)}>Huỷ</Button>}</>;
      extra = <ProgressBar size="sm" value={j?.progress ?? null} tone="info" label="Đang tải lên Drive" />;
    }
  }
  return <div className={s.status}><div className={s.statusLine}>{line}</div>{extra}</div>;
}
