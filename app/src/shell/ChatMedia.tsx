import {useEffect, useRef, useState, useSyncExternalStore} from 'react';
import {Camera, Eraser, ExternalLink, FileText, Film, Music, X} from 'lucide-react';
import {chatImageUrl, insertChatText, uploadChatImage} from '../api/chat.ts';
import {Button, Dialog, IconButton} from '../ui/index.ts';
import {CHAT_IMAGE_ACCEPT, MAX_CHAT_IMAGE_BYTES, uploadName} from './chatImages.ts';
import {MAX_MEDIA_BYTES, mediaTypes} from '../../shared/chatMedia.ts';
import s from './ChatMedia.module.css';

export const ACCEPT = [CHAT_IMAGE_ACCEPT, ...Object.keys(mediaTypes)].join(',');
const extension = (name: string) => /\.[a-z0-9]+$/i.exec(name)?.[0].toLowerCase() ?? '';
const isImage = (file: File) => CHAT_IMAGE_ACCEPT.split(',').includes(file.type) ||
  (!file.type && /\.(png|jpe?g|webp|gif)$/i.test(file.name));

export function validateMedia(file: File): string | null {
  if (!file.size) return 'Tệp trống';
  if (isImage(file)) return file.size > MAX_CHAT_IMAGE_BYTES ? 'Ảnh vượt quá 10 MB' : null;
  if (!mediaTypes[extension(file.name)]) return 'Chọn ảnh, video, âm thanh hoặc PDF được hỗ trợ';
  return file.size > MAX_MEDIA_BYTES ? 'Tệp vượt quá 50 MB' : null;
}

export async function uploadMedia(id: string, file: File): Promise<string> {
  const error = validateMedia(file);
  if (error) throw new Error(error);
  if (isImage(file)) return uploadChatImage(id, file, uploadName(file));
  const res = await fetch(`/api/chats/${encodeURIComponent(id)}/media/${encodeURIComponent(file.name)}`, {method: 'PUT', body: file});
  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.name) throw new Error(data?.error ?? 'Không tải được tệp lên');
  return data.name;
}

function mediaInfo(name: string) {
  const mime = mediaTypes[extension(name)];
  if (mime?.startsWith('video/')) return {Icon: Film, label: 'Video'};
  if (mime?.startsWith('audio/')) return {Icon: Music, label: 'Âm thanh'};
  return {Icon: FileText, label: 'Tài liệu'};
}

export function ChatMedia({chatId, name}: {chatId: string; name: string}) {
  const id = encodeURIComponent(chatId), file = encodeURIComponent(name);
  if (!mediaTypes[extension(name)]) {
    const url = chatImageUrl(id, file);
    return <a target="_blank" rel="noreferrer" href={url}><img src={url} alt="Ảnh đính kèm" loading="lazy" /></a>;
  }
  const {Icon, label} = mediaInfo(name);
  return <a className={s.link} target="_blank" rel="noreferrer" href={`/api/chats/${id}/media/${file}`} title={name}>
    <Icon size={17} aria-hidden />{label} · {extension(name).slice(1).toUpperCase()}<ExternalLink size={14} aria-hidden />
  </a>;
}

export function PendingMedia({file, remove}: {file: File; remove: () => void}) {
  const [src, setSrc] = useState('');
  useEffect(() => {
    if (!isImage(file)) return;
    const url = URL.createObjectURL(file);
    setSrc(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  const {Icon} = mediaInfo(file.name);
  return <div className={s.pending}>
    {isImage(file) ? (src && <img src={src} alt="Ảnh đính kèm" />) : <Icon size={18} aria-hidden />}
    <span title={file.name}>{file.name}</span>
    <IconButton label={isImage(file) ? 'Bỏ ảnh' : `Bỏ ${file.name}`} size="sm" icon={<X size={16} />} onClick={remove} />
  </div>;
}

let captured: File | null = null;
const listeners = new Set<() => void>();
function publish(file: File | null) {
  captured = file;
  listeners.forEach(fn => fn());
}
function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}
export function useCapturedFrame(): File | null {
  return useSyncExternalStore(subscribe, () => captured);
}
export function takeCapturedFrame(): File | null {
  const file = captured;
  if (file) publish(null);
  return file;
}

type Moment = {frame: number; tag: string; props: object};

export function FrameCapture({slug, disabled, current}: {slug: string; disabled: boolean; current: () => Moment | null}) {
  const [moment, setMoment] = useState<Moment | null>(null);
  return <>
    <IconButton size="sm" label="Chụp khung hình để gửi vào chat" icon={<Camera size={18} aria-hidden />}
      disabled={disabled} onClick={() => setMoment(current())} />
    {moment && <Drawing slug={slug} moment={moment} close={() => setMoment(null)} />}
  </>;
}

export async function loadFrame(slug: string, moment: Moment, signal: AbortSignal) {
  // Refuse a newer on-disk preview instead of annotating a different edit.
  const bytes = new TextEncoder().encode(JSON.stringify(moment.props));
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  const headers = {'X-Preview-Hash': Array.from(hash, b => b.toString(16).padStart(2, '0')).join('')};
  const res = await fetch(`/api/projects/${encodeURIComponent(slug)}/chat-frame/${moment.frame}`, {method: 'POST', headers, signal});
  if (res.status === 409 || res.status === 429) throw new Error((await res.json()).error);
  if (!res.ok) throw new Error('Không chụp được khung hình. Hãy cập nhật bản xem trước rồi thử lại.');
  return createImageBitmap(await res.blob());
}

function Drawing({slug, moment, close}: {slug: string; moment: Moment; close: () => void}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const original = useRef<ImageBitmap | null>(null);
  const [ready, setReady] = useState(false);
  const [marked, setMarked] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  function clear() {
    const el = canvas.current, image = original.current;
    if (!el || !image) return;
    el.width = image.width;
    el.height = image.height;
    el.getContext('2d')!.drawImage(image, 0, 0);
    setMarked(false);
  }

  useEffect(() => {
    const ac = new AbortController();
    loadFrame(slug, moment, ac.signal).then(image => {
      if (ac.signal.aborted) { image.close(); return; }
      original.current = image;
      clear();
      setReady(true);
    }).catch(e => {
      if (!ac.signal.aborted) setError(e instanceof TypeError || e instanceof DOMException ? 'Không tải được ảnh. Hãy thử lại.' : e.message);
    });
    return () => { ac.abort(); original.current?.close(); original.current = null; };
  }, [slug, moment]);

  function draw(e: React.PointerEvent<HTMLCanvasElement>) {
    const el = e.currentTarget;
    if (!ready || saving || !e.isPrimary) return;
    const start = e.type === 'pointerdown';
    if (start && e.button === 0) el.setPointerCapture(e.pointerId);
    if (!el.hasPointerCapture(e.pointerId)) return;
    const rect = el.getBoundingClientRect();
    const scale = el.width / rect.width;
    const x = (e.clientX - rect.left) * scale, y = (e.clientY - rect.top) * el.height / rect.height;
    const ctx = el.getContext('2d')!;
    if (start) {
      ctx.strokeStyle = '#ff3355';
      ctx.lineCap = 'round';
      ctx.lineWidth = 3 * scale;
      ctx.beginPath();
      ctx.moveTo(x, y);
      setMarked(true);
    }
    ctx.lineTo(x, y);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x, y);
  }

  function attach() {
    setSaving(true);
    canvas.current?.toBlob(blob => {
      if (!canvas.current) return;
      if (!blob || blob.size > MAX_CHAT_IMAGE_BYTES) {
        setSaving(false);
        setError('Không thể lưu ảnh trong giới hạn 10 MB.');
        return;
      }
      publish(new File([blob], `khung-${moment.frame}.png`, {type: 'image/png'}));
      if (moment.tag) insertChatText(moment.tag);
      close();
    });
  }

  return <Dialog open onOpenChange={v => { if (!v) close(); }} title={`Khung hình ${moment.frame}`}
    description="Vẽ lên ảnh để chỉ chỗ cần sửa, hoặc đính kèm ảnh gốc."
    footer={<>
      <Button icon={<Eraser size={16} aria-hidden />} disabled={!marked || saving} onClick={clear}>Xoá nét</Button>
      <Button variant="primary" disabled={!ready} loading={saving} onClick={attach}>Đính kèm</Button>
    </>}>
    {error && <div role="alert">{error}</div>}
    {!ready && !error && <div role="status">Đang chụp khung hình…</div>}
    <canvas ref={canvas} hidden={!ready} className={s.canvas} aria-label="Vẽ chú thích lên khung hình"
      onPointerDown={draw} onPointerMove={draw} />
  </Dialog>;
}
