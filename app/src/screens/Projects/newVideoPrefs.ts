export type VideoKind = 'ad' | 'knowledge';
export type VideoFormat = 'doc' | 'ngang';

export const KINDS: {value: VideoKind; title: string; hint: string}[] = [
  {value: 'ad', title: 'Quảng cáo khóa học', hint: 'Video ngắn mời người xem đăng ký một khóa học.'},
  {value: 'knowledge', title: 'Chia sẻ kiến thức', hint: 'Giải thích một chủ đề, có dẫn nguồn.'},
];

const KIND_KEY = 'newVideo.kind', FORMAT_KEY = 'newVideo.format';
type Store = Pick<Storage, 'getItem' | 'setItem'>;

/** Last used kind and format; storage may be missing or blocked, then the defaults apply. */
export function loadPrefs(store: Store | undefined = globalThis.localStorage): {kind: VideoKind; format: VideoFormat} {
  let kind: string | null = null, format: string | null = null;
  try { kind = store?.getItem(KIND_KEY) ?? null; format = store?.getItem(FORMAT_KEY) ?? null; } catch { /* blocked storage */ }
  return {kind: kind === 'knowledge' ? 'knowledge' : 'ad', format: format === 'ngang' ? 'ngang' : 'doc'};
}

export function savePrefs(kind: VideoKind, format: VideoFormat, store: Store | undefined = globalThis.localStorage): void {
  try { store?.setItem(KIND_KEY, kind); store?.setItem(FORMAT_KEY, format); } catch { /* blocked storage: the choice just is not remembered */ }
}
