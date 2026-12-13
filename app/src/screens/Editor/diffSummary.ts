import type {Storyboard} from '../../../shared/types.ts';

/** Use the same numbering as the editor, even for projects with internal English scene IDs. */
export function summarizeChange(before: Storyboard, after: Storyboard): string {
  const {scenes: prev, ...oldSettings} = before;
  const {scenes, ...settings} = after;
  const old = new Map(prev.map(scene => [scene.id, scene]));
  const added = scenes.filter(scene => !old.has(scene.id)).length;
  const removed = prev.length + added - scenes.length;
  const edits = scenes.flatMap((scene, i) => {
    const original = old.get(scene.id);
    return original && JSON.stringify(original) !== JSON.stringify(scene) ? [i + 1] : [];
  });
  if (added || removed) {
    if (edits.length || (added && removed)) return 'Đã cập nhật video';
    return added ? `Đã thêm ${added} cảnh` : `Đã xoá ${removed} cảnh`;
  }
  if (edits.length === 1) return `Đã sửa cảnh ${edits[0]}`;
  if (edits.length) return `Đã cập nhật ${edits.length} cảnh`;
  if (scenes.some((s, i) => prev[i].id !== s.id)) return 'Đã đổi thứ tự cảnh';
  return JSON.stringify(settings) === JSON.stringify(oldSettings) ? '' : 'Đã cập nhật video';
}
