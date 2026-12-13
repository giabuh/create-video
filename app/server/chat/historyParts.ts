import {createHash} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
import type {HistoryPart} from '../../shared/history.ts';
import {isObj} from '../routes/util.ts';

export type Sources = Record<string, string>;
type Part = HistoryPart & {apply(): void; typingKey?: string};
const names: Record<string, string> = {
  caption: 'Phụ đề', say: 'Lời đọc', media: 'Tư liệu', voice: 'Giọng đọc', music: 'Nhạc nền',
  duration: 'Thời lượng', scenes: 'Danh sách cảnh', layers: 'Các lớp', transition: 'Chuyển cảnh',
  hook: 'Mở đầu', premise: 'Ý chính', text: 'Lời thoại', visual: 'Hình ảnh', onScreen: 'Chữ trên màn hình', beats: 'Lời thoại',
};
const stringify = (value: unknown) => value === undefined ? null : JSON.stringify(value, null, 2);

export function parseObject(raw: string | undefined) {
  try {
    const value = JSON.parse(raw ?? '');
    if (isObj(value)) return value;
  } catch { /* source files and unfinished JSON can still be restored verbatim */ }
}

// A mixed script may never inherit a review or approval for different wording.
// Structural changes (new directions, different framework, added rows) are
// compared as a complete script so a partial restore cannot split those apart.
const scriptBody = ({status, approved, review, ...body}: Record<string, unknown>) => body;
function scriptRows(a: Record<string, unknown>, b: Record<string, unknown>) {
  const directions = a.status === 'directions' && b.status === 'directions';
  const stages = ['writing', 'review', 'approved'];
  if (!directions && ![a.status, b.status].every(value => stages.includes(String(value)))) return;
  const key = directions ? 'directions' : 'beats';
  const left = a[key], right = b[key];
  if (!Array.isArray(left) || !Array.isArray(right) || left.length !== right.length
    || !isDeepStrictEqual({...scriptBody(a), [key]: null}, {...scriptBody(b), [key]: null})
    || new Set(left.map(row => row?.id)).size !== left.length
    || !left.every((row, i) => isObj(row) && typeof row.id === 'string' && row.id === right[i]?.id)) return;
  return {left, right, directions};
}

// Rebuild all choices from disk for each restore. An id binds the choice to both
// values shown in the comparison. No client-supplied paths or source are written.
export function compare(current: Sources, target: Sources) {
  const result = {...current};
  const parts: Part[] = [];
  for (const file of new Set([...Object.keys(current), ...Object.keys(target)])) {
    if (current[file] === target[file]) continue;
    const board = file.startsWith('projects/') && file.endsWith('/storyboard.json');
    const script = file.startsWith('projects/') && file.endsWith('/script.json');
    const a = board || script ? parseObject(current[file]) : undefined;
    const b = board || script ? parseObject(target[file]) : undefined;
    const idOf = (...fields: unknown[]) => createHash('sha256').update(JSON.stringify([
      file, script && [a?.status, a?.approved, a?.review], ...fields,
    ])).digest('hex');
    if ((board || script) && a && b) {
      const start = parts.length;
      const rows = script && scriptRows(a, b);
      const fields = (left: Record<string, unknown>, right: Record<string, unknown>, prefix: string) => {
        for (const key of new Set([...Object.keys(left), ...Object.keys(right)])) {
          const from = Object.hasOwn(left, key) ? left[key] : undefined;
          const to = Object.hasOwn(right, key) ? right[key] : undefined;
          if (isDeepStrictEqual(from, to)) continue;
          if (board && key === 'scenes' && Array.isArray(from) && Array.isArray(to)
            && from.length === to.length && new Set(from.map(s => s?.id)).size === from.length
            && from.every((s, i) => isObj(s) && typeof s.id === 'string' && s.id === to[i]?.id)) {
            from.forEach((scene, i) => fields(scene, to[i], 'Cảnh ' + scene.id));
            continue;
          }
          const field = Object.hasOwn(names, key) ? names[key] : key;
          const label = prefix + ' · ' + field;
          parts.push({
            id: idOf(prefix, key, from === undefined, from, to === undefined, to), label,
            current: stringify(from), saved: stringify(to),
            typingKey: typeof from === 'string' && typeof to === 'string' && ['say', 'caption', 'text', 'visual', 'onScreen'].includes(key) ? label : undefined,
            apply() {
              if (to === undefined) delete left[key];
              else Object.defineProperty(left, key, {value: to, enumerable: true, configurable: true, writable: true});
              if (rows && isDeepStrictEqual(scriptBody(a), scriptBody(b))) {
                result[file] = target[file];
              } else {
                if (rows && !rows.directions) {
                  a.status = 'writing';
                  delete a.approved;
                  delete a.review;
                }
                result[file] = JSON.stringify(a, null, 2) + '\n';
              }
            },
          });
        }
      };
      if (board) fields(a, b, 'Phân cảnh');
      if (rows) rows.left.forEach((row, i) => fields(row, rows.right[i], (rows.directions ? 'Hướng ' : 'Câu ') + row.id));
      if (parts.length > start || isDeepStrictEqual(a, b)) continue;
    }
    parts.push({
      id: idOf(current[file], target[file]), label: script ? 'Kịch bản' : board ? 'Phân cảnh' : file,
      current: current[file] ?? null, saved: target[file] ?? null,
      apply() { if (target[file] === undefined) delete result[file]; else result[file] = target[file]; },
    });
  }
  return {parts, result};
}
