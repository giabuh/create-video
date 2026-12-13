import {useState} from 'react';
import {ArrowDown, ArrowUp, Captions, Copy, Mic, Trash2} from 'lucide-react';
import type {Storyboard} from '../../../shared/types.ts';
import {Button, ConfirmDialog, IconButton} from '../../ui/index.ts';
import {duplicateScene, moveScene, removeScene, updateScene} from './editorState.ts';
import s from './ScenePanel.module.css';

/** Edits one scene in place. Changes the storyboard only through update(fn). */
export function ScenePanel({storyboard, id, update, onSelect, scripted, children}: {scripted?: boolean; children?: React.ReactNode; storyboard: Storyboard; id: string; update(fn: (sb: Storyboard) => Storyboard): void; onSelect?(id: string | null): void}): React.JSX.Element | null {
  const [ask, setAsk] = useState(false);
  const i = storyboard.scenes.findIndex((x) => x.id === id);
  const scene = storyboard.scenes[i];
  if (!scene) return null;
  const edit = (patch: {say?: string; caption?: string}) => update((sb) => updateScene(sb, id, patch));
  const move = (direction: -1 | 1) => {
    update(sb => moveScene(sb, id, direction));
    onSelect?.(id);
  };
  const duplicate = () => {
    let copyId: string | undefined;
    update(sb => {
      const copy = duplicateScene(sb, id);
      copyId = copy.id;
      return copy.sb;
    });
    if (copyId) onSelect?.(copyId);
  };
  return (
    <section className={s.panel} aria-label={`Cảnh ${id}`}>
      <div className={s.head}>
        <div className={s.scene} key={id}>
          <b>Cảnh {i + 1} / {storyboard.scenes.length}</b>
          <span title={id}>{id}</span>
        </div>
        {!scripted && <span className={s.tools}>
          <IconButton size="sm" label="Dời lên" disabled={i === 0} icon={<ArrowUp size={16} aria-hidden />} onClick={() => move(-1)} />
          <IconButton size="sm" label="Dời xuống" disabled={i === storyboard.scenes.length - 1} icon={<ArrowDown size={16} aria-hidden />} onClick={() => move(1)} />
          <IconButton size="sm" label="Nhân đôi" icon={<Copy size={16} aria-hidden />} onClick={duplicate} />
          <IconButton size="sm" label="Xoá cảnh" icon={<Trash2 size={16} aria-hidden />} onClick={() => setAsk(true)} />
        </span>}
      </div>
      {children}
      <label className={s.field}>
        <span><Mic size={15} aria-hidden />Lời đọc</span>
        <textarea aria-label="Lời đọc" rows={2} readOnly={scripted} value={scene.say ?? ''} onChange={(e) => edit({say: e.target.value})} />
        {scripted && <small>Đổi lời đọc ở bước Kịch bản rồi duyệt lại.</small>}
      </label>
      <label className={s.field}>
        <span><Captions size={16} aria-hidden />Chữ hiện trên màn hình</span>
        <textarea aria-label="Chữ hiện trên màn hình" rows={2} value={scene.caption ?? ''} onChange={(e) => edit({caption: e.target.value})} />
      </label>
      <ConfirmDialog open={ask} onOpenChange={setAsk} title={`Xoá cảnh ${id}?`} description="Cảnh sẽ bị xoá khỏi video này." confirmLabel="Xoá" danger
        onConfirm={() => { setAsk(false); update((sb) => removeScene(sb, id)); onSelect?.((storyboard.scenes[i + 1] ?? storyboard.scenes[i - 1])?.id ?? null); }} />
    </section>
  );
}
