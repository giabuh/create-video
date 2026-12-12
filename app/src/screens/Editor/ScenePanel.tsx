import {useParams} from 'react-router';
import {useState} from 'react';
import {ArrowDown, ArrowUp, Copy, Trash2} from 'lucide-react';
import type {Storyboard} from '../../../shared/types.ts';
import {useChatBusy} from '../../api/chat.ts';
import {Button, ConfirmDialog, IconButton} from '../../ui/index.ts';
import {duplicateScene, moveScene, removeScene, updateScene} from './editorState.ts';
import s from './ScenePanel.module.css';

/** Edits one scene in place. Changes the storyboard only through update(fn). */
export function ScenePanel({storyboard, id, update, onSelect}: {storyboard: Storyboard; id: string; update(fn: (sb: Storyboard) => Storyboard): void; onSelect?(id: string | null): void}): React.JSX.Element | null {
  const [ask, setAsk] = useState(false);
  const {slug}=useParams();
  const busy = useChatBusy(slug) !== null;
  const i = storyboard.scenes.findIndex((x) => x.id === id);
  const scene = storyboard.scenes[i];
  if (!scene) return null;
  const edit = (patch: {say?: string; caption?: string}) => update((sb) => updateScene(sb, id, patch));
  return (
    <section className={s.panel} aria-label={`Cảnh ${id}`}>
      <div className={s.head}>
        <b>Cảnh {id}</b>
        {busy && <span role="status">AI đang sửa…</span>}
        <span className={s.tools}>
          <IconButton size="sm" label="Dời lên" disabled={busy || i === 0} icon={<ArrowUp size={16} aria-hidden />} onClick={() => { update((sb) => moveScene(sb, id, -1)); onSelect?.(id); }} />
          <IconButton size="sm" label="Dời xuống" disabled={busy || i === storyboard.scenes.length - 1} icon={<ArrowDown size={16} aria-hidden />} onClick={() => { update((sb) => moveScene(sb, id, 1)); onSelect?.(id); }} />
          <IconButton size="sm" label="Nhân đôi" disabled={busy} icon={<Copy size={16} aria-hidden />} onClick={() => { const copy = duplicateScene(storyboard, id).id; update((sb) => duplicateScene(sb, id).sb); onSelect?.(copy); }} />
          <IconButton size="sm" label="Xoá cảnh" disabled={busy} icon={<Trash2 size={16} aria-hidden />} onClick={() => setAsk(true)} />
        </span>
      </div>
      <label className={s.field}>Lời đọc
        <textarea aria-label="Lời đọc" rows={2} disabled={busy} value={scene.say ?? ''} onChange={(e) => edit({say: e.target.value})} />
      </label>
      <label className={s.field}>Chữ hiện trên màn hình
        <textarea aria-label="Chữ hiện trên màn hình" rows={2} disabled={busy} value={scene.caption ?? ''} onChange={(e) => edit({caption: e.target.value})} />
      </label>
      <ConfirmDialog open={ask} onOpenChange={setAsk} title={`Xoá cảnh ${id}?`} description="Cảnh sẽ bị xoá khỏi video này." confirmLabel="Xoá" danger
        onConfirm={() => { setAsk(false); update((sb) => removeScene(sb, id)); onSelect?.((storyboard.scenes[i + 1] ?? storyboard.scenes[i - 1])?.id ?? null); }} />
    </section>
  );
}
