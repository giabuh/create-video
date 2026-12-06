import type {Storyboard} from '../../../shared/types.ts';

const FIELD: Record<string, string> = {say: 'lời đọc', caption: 'chữ hiện', media: 'media', motion: 'chuyển động', duration: 'thời lượng', voice: 'giọng', overlay: 'chữ phủ'};
const differs = (a: unknown, b: unknown) => JSON.stringify(a) !== JSON.stringify(b);

/** Vietnamese one-liner of what changed between two storyboards (scenes matched by id); "" when equal. */
export function summarizeChange(before: Storyboard, after: Storyboard): string {
  const parts: string[] = [];
  const old = new Map(before.scenes.map((s) => [s.id, s]));
  const kept = new Set(after.scenes.map((s) => s.id));
  for (const s of after.scenes) {
    const o = old.get(s.id) as Record<string, unknown> | undefined;
    if (!o) { parts.push(`thêm cảnh ${s.id}`); continue; }
    const n = s as Record<string, unknown>;
    const keys = [...new Set([...Object.keys(o), ...Object.keys(n)])].filter((k) => k !== 'id' && differs(o[k], n[k]));
    if (keys.length) parts.push(`cảnh ${s.id} (${keys.map((k) => FIELD[k] ?? k).join(', ')})`);
  }
  for (const s of before.scenes) if (!kept.has(s.id)) parts.push(`xoá cảnh ${s.id}`);
  const order = (sb: Storyboard, other: Set<string>) => sb.scenes.map((s) => s.id).filter((id) => other.has(id)).join();
  const both = new Set(before.scenes.map((s) => s.id).filter((id) => kept.has(id)));
  if (order(before, both) !== order(after, both)) parts.push('đổi thứ tự cảnh');
  const top = (sb: Storyboard) => Object.entries(sb).filter(([k]) => k !== 'scenes');
  const bt = Object.fromEntries(top(before)); const at = Object.fromEntries(top(after));
  for (const k of new Set([...Object.keys(bt), ...Object.keys(at)])) if (differs(bt[k], at[k])) parts.push(k === 'cta' ? 'CTA' : k);
  return parts.length ? `AI vừa đổi: ${parts.join(', ')}` : '';
}
