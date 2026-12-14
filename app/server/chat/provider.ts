import type {AccessMode, ChatAnswer} from '../../shared/types.ts';
import type {TurnOpts} from './runner.ts';

export interface ProviderControls {
  steer(prompt: string, images: string[]): Promise<void>;
  answer(id: string, answer: ChatAnswer): Promise<void>;
}

// A research turn may run only the source tool, one read-or-record subcommand with plain words or single-quoted
// arguments: no shell syntax, no other program, no subcommand that edits beats (link, unlink, label).
const RESEARCH_COMMAND = /^python3 tools\/sources\.py (?:add|list|find|show|claim|claims)(?: +(?:[\w\-.,/:=@%+]|'[^'\r\n]*')+)* *$/;
export function researchCommand(command: unknown): command is string {
  return typeof command === 'string' && command.length <= 8000 && RESEARCH_COMMAND.test(command);
}
export const RESEARCH_DENIED = 'Lượt đọc nguồn chỉ được chạy python3 tools/sources.py và tìm kiếm web';
export const RESEARCH_RESUME = 'Lượt đọc nguồn luôn chạy trong phiên mới';

export type ProviderTurn = TurnOpts & {
  access: AccessMode;
  images: string[];
  controls: (controls: ProviderControls) => void;
};
