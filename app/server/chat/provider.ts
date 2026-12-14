import type {AccessMode, ChatAnswer} from '../../shared/types.ts';
import type {TurnOpts} from './runner.ts';

export interface ProviderControls {
  steer(prompt: string, images: string[]): Promise<void>;
  answer(id: string, answer: ChatAnswer): Promise<void>;
}

// A research turn may run only the source tool. The command is split into plain words or single-quoted strings (no shell
// syntax), then each subcommand's positional arguments and flags are checked against this turn's scope.
export type ResearchScope = {slug: string; files: string[]};
type Check = (value: string, scope: ResearchScope) => boolean;
const id: Check = v => /^[a-z0-9][a-z0-9-]*$/.test(v);
const text: Check = v => v.trim().length > 0 && v.length <= 4000 && !v.startsWith('-');
const number: Check = v => /^\d{1,6}$/.test(v);
const project: Check = (v, s) => v === 'projects/' + s.slug;
// A local file only when it is one of this turn's request files, exactly; anything else must be a web address.
const target: Check = (v, s) => s.files.includes(v) || /^https?:\/\/[^\s/]+\S*$/i.test(v);
// link, unlink, label and shot are left out. add --refresh (rewrites a snapshot existing claims rest on), claim --beat
// (tying claims to beats is the main session's work) and claim --unchecked (records a quote nothing verified) are refused.
const SUBCOMMANDS: Record<string, {args: Check[]; min: number; flags: Record<string, Check>; required?: string[]}> = {
  add: {args: [target], min: 1, flags: {'--by': v => v === 'creator' || v === 'assistant', '--title': text}},
  list: {args: [project], min: 0, flags: {}},
  find: {args: [id, text], min: 2, flags: {}},
  show: {args: [id], min: 1, flags: {'--page': number, '--from': number}},
  claim: {args: [project], min: 1, flags: {'--source': id, '--quote': text, '--text': text, '--where': text}, required: ['--source', '--quote', '--text']},
  claims: {args: [project], min: 1, flags: {}},
};
const COMMAND = /^python3 tools\/sources\.py((?: +(?:[\w\-.,/:=@%+]|'[^'\r\n]*')+)*) *$/;
export function researchCommand(command: unknown, scope: ResearchScope | undefined): command is string {
  if (!scope || typeof command !== 'string' || command.length > 8000) return false;
  const m = COMMAND.exec(command);
  if (!m) return false;
  const raw = m[1].match(/(?:[\w\-.,/:=@%+]|'[^'\r\n]*')+/g) ?? [];
  // A token starting with a quote may still look like a flag to argparse, so flags are recognised on the decoded word.
  const [sub, ...words] = raw.map(t => t.replace(/'([^']*)'/g, '$1'));
  const spec = SUBCOMMANDS[sub];
  if (!spec || raw[0] !== sub) return false;
  const seen = new Set<string>();
  let positional = 0;
  for (let i = 0; i < words.length; i++) {
    const word = words[i];
    if (word.startsWith('-')) {
      const check = Object.hasOwn(spec.flags, word) ? spec.flags[word] : undefined;
      const value = words[++i];
      if (!check || seen.has(word) || value === undefined || !check(value, scope)) return false;
      seen.add(word);
    } else if (positional >= spec.args.length || !spec.args[positional++](word, scope)) return false;
  }
  return positional >= spec.min && (spec.required ?? []).every(f => seen.has(f));
}
export const RESEARCH_DENIED = 'Lượt đọc nguồn chỉ được chạy python3 tools/sources.py và tìm kiếm web';
export const RESEARCH_RESUME = 'Lượt đọc nguồn luôn chạy trong phiên mới';
export const RESEARCH_SCOPE = 'Lượt đọc nguồn thiếu dự án hoặc tệp được phép';
export const RESEARCH_CODEX = 'Lượt đọc nguồn hiện chỉ chạy với Claude. Hãy chuyển sang Claude để đọc nguồn.';
// NOT ENABLED. Codex research turns stay off: in its read-only sandbox Codex reads any local file without an approval
// request, and an approved "sources.py add <url>" could carry that data out. The Codex policy code and tests are kept
// for when narrower readable roots or a permission profile close this, verified live with a logged-in CLI.
// Only tests flip this flag.
export const codexResearch = {enabled: false};

export type ProviderTurn = TurnOpts & {
  access: AccessMode;
  images: string[];
  controls: (controls: ProviderControls) => void;
  /** Set for a research turn: the project and request files its source commands are limited to. */
  research?: ResearchScope;
};
