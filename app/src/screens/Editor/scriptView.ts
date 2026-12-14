import type {ScriptCheck, ScriptDirection, ScriptFinding, ScriptPayload, ScriptStatus} from '../../../shared/types.ts';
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
