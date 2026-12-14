import type {LibraryEntry, LibraryIndex} from './types.ts';

/** lower case, accents and `đ` folded: "Lớp Đào tạo" -> "lop dao tao" */
export function fold(text: string): string {
  return text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replaceAll('đ', 'd');
}

export type MediaQuery = {text: string; type?: 'image' | 'video'; orientation?: 'portrait' | 'landscape' | 'square'};

// visibleText is written by the describe step and is not part of LibraryEntry; older entries may lack tags too.
const fields = (name: string, e: LibraryEntry & {visibleText?: string[]}) =>
  [name, e.description ?? '', (e.tags ?? []).join(' '), (e.visibleText ?? []).join(' ')].map(fold);

/**
 * Every folded query term must appear in the file name, description, tags or visibleText.
 * Score = number of those fields holding a term; ties go to the lower use count, then the name.
 * Empty text: every entry passing the filters, least used first (index order breaks ties).
 */
export function findMedia(index: LibraryIndex, counts: Record<string, number>, q: MediaQuery): {name: string; score: number}[] {
  const terms = [...new Set(fold(q.text).split(/\s+/).filter(Boolean))];
  const uses = (n: string) => counts[n] ?? 0;
  const hits: {name: string; score: number}[] = [];
  for (const [name, e] of Object.entries(index)) {
    if ((q.type && e.type !== q.type) || (q.orientation && e.orientation !== q.orientation)) continue;
    if (!terms.length) { hits.push({name, score: 0}); continue; }
    const fs = fields(name, e);
    if (!terms.every((t) => fs.some((f) => f.includes(t)))) continue;
    hits.push({name, score: fs.filter((f) => terms.some((t) => f.includes(t))).length});
  }
  return hits.sort((a, b) => b.score - a.score || uses(a.name) - uses(b.name) || (terms.length ? (a.name < b.name ? -1 : a.name > b.name ? 1 : 0) : 0));
}
