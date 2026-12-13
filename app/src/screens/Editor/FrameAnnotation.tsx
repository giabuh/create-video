import {useEffect, useRef, useState} from 'react';
import {ArrowUpRight, MapPin, Square, Undo2} from 'lucide-react';
import type {RenderProps} from '../../../shared/types.ts';
import {loadFrame} from '../../shell/ChatMedia.tsx';
import {MAX_CHAT_IMAGE_BYTES} from '../../shell/chatImages.ts';
import {Button, Dialog, fmtClock, IconButton, Segmented} from '../../ui/index.ts';
import {useFeedback} from './Feedback.tsx';
import {describeMarks, locate, paintMarks, type Mark, type Point} from './annotations.ts';
import {momentTag} from './moment.ts';
import s from './FrameAnnotation.module.css';

export type Snapshot = {frame: number; scene: string; props: RenderProps; pin?: Point};

export function FrameAnnotation({slug, snapshot, close}: {slug: string; snapshot: Snapshot; close(): void}) {
  const {open} = useFeedback();
  const {frame, scene, props} = snapshot;
  const at = frame / props.fps;
  const [end, setEnd] = useState('');
  const until = end.trim() ? Number(end.replace(',', '.')) : undefined;
  const invalid = until !== undefined && !(until > at && until <= props.totalSeconds);
  const [tool, setTool] = useState<Mark['kind']>('pin');
  const [marks, setMarks] = useState<Mark[]>(() => snapshot.pin ? [{kind: 'pin', from: snapshot.pin}] : []);
  const drawing = useRef<Point | null>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [source, setSource] = useState<ImageBitmap>();
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    let bitmap: ImageBitmap | undefined;
    loadFrame(slug, {...snapshot, tag: ''}, controller.signal).then(image => {
      if (controller.signal.aborted) return image.close();
      bitmap = image;
      setSource(image);
    }).catch(e => {
      if (!controller.signal.aborted) setError(e instanceof TypeError ? 'Không tải được ảnh. Hãy thử lại.' : e.message);
    });
    return () => { controller.abort(); bitmap?.close(); };
  }, [slug, snapshot]);

  useEffect(() => {
    if (canvas.current && source) paintMarks(canvas.current, source, marks);
  }, [source, marks]);

  function draw(e: React.PointerEvent<HTMLCanvasElement>) {
    const el = e.currentTarget;
    if (!source || saving || !e.isPrimary) return;
    const point = locate(el.getBoundingClientRect(), e.clientX, e.clientY);
    if (e.type === 'pointerdown' && e.button === 0) {
      el.setPointerCapture(e.pointerId);
      drawing.current = point;
    }
    if (!drawing.current || !el.hasPointerCapture(e.pointerId)) return;
    const from = drawing.current;
    const mark: Mark = tool === 'pin' ? {kind: 'pin', from: point} : {kind: tool, from, to: point};
    if (e.type === 'pointerup' || e.type === 'pointercancel') {
      drawing.current = null;
      if (e.type === 'pointercancel' || (tool !== 'pin' && Math.hypot(from.x - point.x, from.y - point.y) < .005)) {
        paintMarks(el, source, marks);
      } else setMarks([...marks, mark]);
    } else paintMarks(el, source, [...marks, mark]);
  }

  function attach() {
    if (!canvas.current || invalid || !source) return;
    setSaving(true);
    canvas.current.toBlob(blob => {
      if (!canvas.current) return;
      if (!blob || blob.size > MAX_CHAT_IMAGE_BYTES) {
        setSaving(false);
        setError('Không thể lưu ảnh trong giới hạn 10 MB.');
        return;
      }
      close();
      open({
        label: `Cảnh ${scene} · ${fmtClock(at)}${until ? ' – ' + fmtClock(until) : ''}`, scene, at, until,
        context: momentTag(scene, frame, props.fps) + describeMarks(marks),
        image: new File([blob], `khung-${frame}.png`, {type: 'image/png'}),
      });
    });
  }

  return <Dialog open onOpenChange={v => { if (!v) close(); }} title={`Cảnh ${scene} · ${fmtClock(at)}`}
    description="Chạm để ghim hoặc kéo để khoanh vùng cần sửa."
    footer={<Button variant="primary" disabled={!source || invalid} loading={saving} onClick={attach}>Viết góp ý</Button>}>
    <div className={s.tools}>
      <Segmented<Mark['kind']> size="sm" aria-label="Chú thích" value={tool} onChange={setTool} options={[
        {value: 'pin', icon: <MapPin size={15} />, label: 'Ghim'},
        {value: 'box', icon: <Square size={15} />, label: 'Khung'},
        {value: 'arrow', icon: <ArrowUpRight size={15} />, label: 'Mũi tên'},
      ]} />
      <IconButton size="sm" label="Hoàn tác nét vẽ" icon={<Undo2 size={17} />} disabled={!marks.length || saving}
        onClick={() => setMarks(marks.slice(0, -1))} />
    </div>
    {error && <p role="alert">{error}</p>}
    {!source && !error && <p role="status">Đang chụp khung hình…</p>}
    {source && <canvas ref={canvas} width={source.width} height={source.height} className={s.canvas}
      aria-label="Chú thích lên khung hình" onPointerDown={draw} onPointerMove={draw} onPointerUp={draw} onPointerCancel={draw} />}
    <label className={s.range}>Đến giây (tuỳ chọn)
      <input type="text" inputMode="decimal" placeholder="Chỉ khung này" value={end} aria-invalid={invalid}
        disabled={saving} onChange={e => setEnd(e.target.value)} />
    </label>
    {invalid && <small role="alert">Nhập thời điểm sau {at.toFixed(3)} và tối đa {props.totalSeconds} giây.</small>}
  </Dialog>;
}
