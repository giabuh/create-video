import type {ScriptCheck, ScriptClaim, ScriptDirection, ScriptFile, ScriptFinding, ScriptPayload, ScriptStatus, SourceInfo} from '../../../shared/types.ts';
import {needsFrameReview, type Workspace} from '../../../shared/workspace.ts';

export const searchable = (text: string) => text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replaceAll('đ', 'd');

export type Pane = 'script' | 'video';

export const STATUS_TEXT: Record<ScriptStatus, string> = {
  brief: 'AI đang viết brief', directions: 'Chờ bạn chọn hướng', writing: 'AI đang viết kịch bản', review: 'Chờ bạn duyệt', approved: 'Đã duyệt',
};

/** Chat tag for one beat of the script, e.g. "[kịch bản · câu hook] ". */
export const scriptTag = (beatId: string): string => `[kịch bản · câu ${beatId}] `;
export const chooseMessage = (d: ScriptDirection): string => `Tôi chọn hướng ${d.id}: ${d.hook}`;
export const APPROVE_MESSAGE = 'Tôi duyệt kịch bản.';

export const hasScript = (p: ScriptPayload | undefined): boolean => !!p && (!!p.script || !!p.broken);

export function defaultStage(p: ScriptPayload | undefined, sceneCount: number, state: Workspace) {
  if (!hasScript(p)) return 4;
  const status = p?.script?.status;
  if (status === 'brief' || status === 'directions') return 1;
  if (!p?.check?.approved) return 2;
  if (!sceneCount || state.paused || needsFrameReview(state, p.check.hash)) return 3;
  return 4;
}

export const canApprove = (p: ScriptPayload): boolean => p.script?.status === 'review' && !!p.check && p.check.errors.length === 0;

/** Findings of one beat; null = findings about the whole script. */
export function findingsFor(check: ScriptCheck | null, beat: string | null): {errors: ScriptFinding[]; warnings: ScriptFinding[]} {
  const of = (list: ScriptFinding[]) => list.filter((f) => f.beat === beat);
  return {errors: of(check?.errors ?? []), warnings: of(check?.warnings ?? [])};
}


// ---- Sources of the script (spec "Sources, claims and media search" section 4) ----
// script.json is hand- and tool-written: every read below tolerates a malformed `sourcing`.

const claimsOf = (script: ScriptFile): ScriptClaim[] => {
  const list = script.sourcing?.claims;
  return Array.isArray(list) ? list.filter((c): c is ScriptClaim => !!c && typeof c === 'object' && typeof c.source === 'string' && typeof c.quote === 'string' && typeof c.text === 'string' && Array.isArray(c.beats)) : [];
};
const sourceOf = (sources: Record<string, SourceInfo>, id: string): SourceInfo | null => (Object.hasOwn(sources, id) ? sources[id] : null);

/** The claims of one beat with their source (null = not in the payload), and its "advice"/"bridge" label. */
export function beatSources(script: ScriptFile, sources: Record<string, SourceInfo>, beatId: string): {
  claims: {claim: ScriptClaim; source: SourceInfo | null}[]; label: 'advice' | 'bridge' | null;
} {
  const labels = script.sourcing?.labels;
  const raw = labels && typeof labels === 'object' && !Array.isArray(labels) && Object.hasOwn(labels, beatId) ? labels[beatId] : null;
  return {
    claims: claimsOf(script).filter(c => c.beats.includes(beatId)).map(claim => ({claim, source: sourceOf(sources, claim.source)})),
    label: raw === 'advice' || raw === 'bridge' ? raw : null,
  };
}

/** `addedBy` is in library/sources-index.json; the payload may not carry it yet. */
type Supplied = SourceInfo & {addedBy?: unknown};

/** Every known source the script names, with how many of its lines cite it; creator-supplied first, then by title. */
export function scriptSources(script: ScriptFile, sources: Record<string, SourceInfo>): (SourceInfo & {id: string; claims: number})[] {
  const listed = script.sourcing?.sources;
  const claims = claimsOf(script);
  const ids = new Set([...(Array.isArray(listed) ? listed.filter(id => typeof id === 'string') : []), ...claims.map(c => c.source)]);
  const lines = new Set((script.beats ?? []).map(b => b.id));
  const rank = (s: Supplied) => (s.addedBy === 'creator' ? 0 : 1);
  return [...ids].flatMap(id => {
    const info = sourceOf(sources, id);
    if (!info) return [];
    const cited = new Set(claims.filter(c => c.source === id).flatMap(c => c.beats.filter(b => lines.has(b))));
    return [{...info, id, claims: cited.size}];
  }).sort((a, b) => rank(a) - rank(b) || chipTitle(a.title, a.id).localeCompare(chipTitle(b.title, b.id), 'vi'));
}

/** Source title for a chip: the id when the title is blank, cut with an ellipsis past 28 characters. */
export function chipTitle(title: string | null | undefined, id: string, max = 28): string {
  const t = (title ?? '').trim() || id;
  const chars = Array.from(t);
  return chars.length > max ? chars.slice(0, max).join('').trimEnd() + '…' : t;
}

/** The url when it is http(s), else null: never link javascript:, data: or file: urls. */
export function safeLink(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const u = new URL(url);
    return u.protocol === 'http:' || u.protocol === 'https:' ? u.href : null;
  } catch {
    return null;
  }
}
