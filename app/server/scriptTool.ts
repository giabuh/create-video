import path from 'node:path';
import {safeJoin} from './paths.ts';
import {collect, parseLastJsonLine} from './procs.ts';
import type {ScriptPayload} from '../shared/types.ts';

// Absolute: the data root may be a temp dir (tests, REEL_ROOT); the tool derives the repo root from the project path.
const TOOL = path.resolve(import.meta.dirname, '..', '..', 'tools', 'script.py');
/** Exit code of tools/script.py when the file changed since --rev. */
export const SCRIPT_CONFLICT = 3;
export type ScriptReply = Partial<ScriptPayload> & {ok: boolean; errors?: string[]; conflict?: boolean};

/** Runs `tools/script.py <cmd> projects/<slug> ...args --json`. A short-lived process, never the TTS worker (it serves one request at a time). */
export async function runScript(cmd: string, slug: string, args: string[] = []): Promise<{code: number | null; reply: ScriptReply}> {
  const out = await collect('python3', [TOOL, cmd, safeJoin('projects', slug), ...args, '--json']);
  try {
    return {code: out.code, reply: parseLastJsonLine(out.stdout) as ScriptReply};
  } catch {
    const last = out.stderr.trim().split('\n').filter(Boolean).pop();
    return {code: out.code, reply: {ok: false, errors: [last ?? `script.py exited with code ${out.code}`]}};
  }
}
