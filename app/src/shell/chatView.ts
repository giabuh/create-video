import type {ChatEvent} from '../../shared/types.ts';

/** Request IDs may be reused across turns. Follow-ups belong to the current turn. */
export function currentTurn(events: ChatEvent[]) {
  const start = events.findLastIndex(e => e.kind === 'user' && !e.followup);
  const resolved = new Set<string>();
  const requests: Extract<ChatEvent, {kind: 'request'}>[] = [];
  let lastTool: Extract<ChatEvent, {kind: 'tool'}> | undefined;
  for (const event of events.slice(start)) {
    if (event.kind === 'tool') lastTool = event;
    if (event.kind === 'request') requests.push(event);
    if (event.kind === 'resolved') resolved.add(event.id);
  }
  return {lastTool, requests: requests.filter(e => !resolved.has(e.id))};
}

export const draftAfter = (draft: string, e: ChatEvent): string => (e.kind === 'delta' ? draft + e.text : '');
export function isInterrupted(events: ChatEvent[], running: boolean): boolean {
  const k = events.at(-1)?.kind;
  return !running && (k === 'user' || k === 'text' || k === 'tool');
}
export function limitText(l: {account: string; resetsAt: number | null}): string {
  if (l.resetsAt == null) return `${l.account} hết limit`;
  const t = new Date(l.resetsAt * 1000).toLocaleTimeString('vi-VN', {hour: '2-digit', minute: '2-digit', hour12: false});
  return `${l.account} hết limit (reset ${t})`;
}
