import type {ScriptCheck, ScriptDirection, ScriptFinding, ScriptPayload, ScriptStatus} from '../../../shared/types.ts';

export type Pane = 'script' | 'video';

export const STATUS_TEXT: Record<ScriptStatus, string> = {
  brief: 'Claude đang viết brief', directions: 'Chờ bạn chọn hướng', writing: 'Claude đang viết kịch bản', review: 'Chờ bạn duyệt', approved: 'Đã duyệt',
};

/** Chat tag for one beat of the script, e.g. "[kịch bản · câu hook] ". */
export const scriptTag = (beatId: string): string => `[kịch bản · câu ${beatId}] `;
export const chooseMessage = (d: ScriptDirection): string => `Tôi chọn hướng ${d.id}: ${d.hook}`;
export const APPROVE_MESSAGE = 'Tôi duyệt kịch bản.';

export const hasScript = (p: ScriptPayload | undefined): boolean => !!p && (!!p.script || !!p.broken);

/** The script view while the script still needs the owner or nothing is built yet; projects without script.json stay on the video. */
export function defaultPane(p: ScriptPayload | undefined, sceneCount: number): Pane {
  if (!hasScript(p)) return 'video';
  return p?.check?.approved && sceneCount > 0 ? 'video' : 'script';
}

export const canApprove = (p: ScriptPayload): boolean => p.script?.status === 'review' && !!p.check && p.check.errors.length === 0;

/** Findings of one beat; null = findings about the whole script. */
export function findingsFor(check: ScriptCheck | null, beat: string | null): {errors: ScriptFinding[]; warnings: ScriptFinding[]} {
  const of = (list: ScriptFinding[]) => list.filter((f) => f.beat === beat);
  return {errors: of(check?.errors ?? []), warnings: of(check?.warnings ?? [])};
}
