import {useState} from 'react';
import {ImagePlus, Replace, Sparkles, Upload} from 'lucide-react';
import type {SceneSpec} from '../../../shared/types.ts';
import {useLibrary} from '../../api/hooks.ts';
import {useUploads} from '../../api/upload.ts';
import {Button, Dialog, Input, Select, toast} from '../../ui/index.ts';
import {useEditor} from './EditorContext.tsx';
import {useFeedback} from './Feedback.tsx';
import {Thumb} from './SceneThumb.tsx';
import s from './Workspace.module.css';

export const mediaSlots = (scene: SceneSpec) => [
  ...(scene.media ?? []).map((m, i) => ({key: 'media' + i, name: m.src, layer: false, i})),
  ...(scene.motion ?? []).flatMap((m, i) =>
    typeof m.props?.src === 'string' && /\.(mp4|mov|webm|mkv|jpe?g|webp|png)$/i.test(m.props.src)
      ? [{key: 'motion' + i, name: m.props.src, layer: true, i}]
      : [],
  ),
];

export function replaceMedia(scene: SceneSpec, key: string, name: string, from: number): SceneSpec {
  const slot = mediaSlots(scene).find((v) => v.key === key);
  if (slot?.layer)
    return {...scene, motion: scene.motion!.map((m, i) => (i !== slot.i ? m : {...m, props: {...m.props, src: name, from}}))};
  if (!slot) return {...scene, media: [{src: name, from}]};
  return {...scene, media: scene.media!.map((m, i) => (i !== slot.i ? m : {...m, src: name, from}))};
}

function Picker({id, close}: {id: string; close(): void}) {
  const {storyboard, update} = useEditor();
  const feedback = useFeedback(),
    lib = useLibrary();
  const {upload, items} = useUploads();
  const scene = storyboard.scenes.find((s) => s.id === id);
  const slots = scene ? mediaSlots(scene) : [];
  const [slot, pickSlot] = useState(slots[0]?.key ?? '');
  const [base] = useState(() => slots.map((v) => v.name).join('\n'));
  const [filter, setFilter] = useState('');
  const [preview, setPreview] = useState('');
  const changed = base !== slots.map((v) => v.name).join('\n');
  const shown = Object.entries(lib.data?.data ?? {})
    .filter(([file, m]) => (file + ' ' + m.description + ' ' + m.tags.join(' ')).toLowerCase().includes(filter.toLowerCase()))
    .sort(([a], [b]) => (lib.data?.usage[a]?.length ?? 0) - (lib.data?.usage[b]?.length ?? 0));
  const useFile = async () => {
    const m = lib.data?.data[preview];
    if (!m || changed) return;
    if (scene) {
      const from = m.type === 'video' ? (m.goodRanges?.[0]?.[0] ?? 0) : 0;
      update((sb) => ({...sb, scenes: sb.scenes.map((sc) => (sc.id === id ? replaceMedia(sc, slot, preview, from) : sc))}));
    } else {
      try {
        await feedback.save({action: 'media', id, name: preview});
      } catch {
        return;
      }
    }
    toast({title: 'Đã chọn tư liệu · ' + id, description: 'Khi kiểm tra lại, bản nháp sẽ dùng lựa chọn mới.'});
    close();
  };
  return (
    <Dialog
      open
      onOpenChange={(v) => {
        if (!v) close();
      }}
      size="lg"
      title={'Tư liệu · ' + id}
      footer={
        <>
          <Button
            variant="ghost"
            icon={<Sparkles size={15} />}
            onClick={() => {
              close();
              feedback.open({label: 'Tư liệu · ' + id, scene: id, initial: 'Đề xuất tư liệu khác cho cảnh này. '});
            }}
          >
            Nhờ AI tìm
          </Button>
          <Button variant="primary" disabled={!preview || changed} onClick={() => void useFile()}>
            Dùng tư liệu này
          </Button>
        </>
      }
    >
      {changed && <p role="alert">Cảnh đã thay đổi. Mở lại danh sách để chọn tư liệu.</p>}
      {slots.length > 1 && (
        <Select
          aria-label="Lớp cần đổi"
          value={slot}
          onChange={pickSlot}
          options={slots.map((v) => ({value: v.key, label: v.name}))}
        />
      )}
      <div className={s.actions}>
        <Input
          placeholder="Tìm theo tên, thẻ hoặc mô tả…"
          aria-label="Tìm tư liệu"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        />
        <label className={s.upload}>
          <Upload size={16} />
          Tải lên
          <input
            type="file"
            hidden
            accept="image/*,video/*"
            onChange={(e) => void upload(Array.from(e.target.files ?? []), 'media')}
          />
        </label>
      </div>
      {items
        .filter((i) => i.target === 'media')
        .slice(-1)
        .map((i) => (
          <small key={i.file.name}>
            {i.file.name} · {i.state}
          </small>
        ))}
      {preview && (
        <div className={s.sample}>
          {lib.data?.data[preview]?.type === 'video' ? (
            <video controls key={preview} src={'/library/' + encodeURIComponent(preview)} />
          ) : (
            <img alt={preview} src={'/library/' + encodeURIComponent(preview)} />
          )}
        </div>
      )}
      {lib.isLoading ? 'Đang tải thư viện…' : !shown.length ? 'Không có tư liệu phù hợp.' : null}
      <div className={s.tiles}>
        {shown.map(([name, m]) => (
          <button key={name} type="button" aria-pressed={preview === name} title={name} onClick={() => setPreview(name)}>
            <span>
              <Thumb bg={undefined} scene={{id, media: [{src: name}]}} />
            </span>
            {m.description || name}
          </button>
        ))}
      </div>
    </Dialog>
  );
}
export function SceneMediaButton({id}: {id: string}) {
  const [open, set] = useState(false);
  const {storyboard, playerRef} = useEditor();
  const existing = storyboard.scenes.find((sc) => sc.id === id);
  const {state} = useFeedback();
  const has = existing ? mediaSlots(existing).length > 0 : !!state.picks[id];
  return (
    <>
      <Button
        size="sm"
        onClick={() => {
          playerRef.current?.pause();
          set(true);
        }}
        icon={has ? <Replace size={15} /> : <ImagePlus size={15} />}
      >
        {has ? 'Đổi tư liệu' : 'Chọn tư liệu'}
      </Button>
      {open && <Picker id={id} close={() => set(false)} />}
    </>
  );
}
