import {spawn} from 'node:child_process';
import readline from 'node:readline';
import type {ChatEvent, LimitInfo} from '../../shared/types.ts';
import {repoRoot} from '../paths.ts';
import {background} from '../resources.ts';
import {childEnv, type Account} from './accounts.ts';
import {parseCodexLine} from './codexStream.ts';
import {parseLine} from './stream.ts';

export const claudeBin = (): string => process.env.REEL_CLAUDE_BIN ?? 'claude';

export const codexBin = (): string => process.env.REEL_CODEX_BIN ?? 'codex';

export type TurnOpts = {
  sessionId: string; resume: boolean; account: Account; model?: string; effort?: string; prompt: string; systemAppend: string; signal: AbortSignal;
  onEvent(e: ChatEvent): void; onInit?(threadId: string | null): void; onLimit?(l: LimitInfo): void;
};

export function turnArgs(o: Pick<TurnOpts, 'sessionId' | 'resume' | 'systemAppend' | 'model' | 'effort'>): string[] {
  return ['-p', '--output-format', 'stream-json', '--verbose', '--include-partial-messages', '--permission-mode', 'dontAsk',
    o.resume ? '--resume' : '--session-id', o.sessionId, '--append-system-prompt', o.systemAppend, ...(o.model ? ['--model', o.model] : []), ...(o.effort ? ['--effort', o.effort] : [])];
}

export function codexArgs(o: Pick<TurnOpts, 'sessionId' | 'resume' | 'systemAppend' | 'model' | 'effort'>): string[] {
  // JSON string escapes are valid TOML basic-string escapes
  const common = ['--json', '--skip-git-repo-check', '-c', `developer_instructions=${JSON.stringify(o.systemAppend)}`,
    ...(o.model ? ['-m', o.model] : []), ...(o.effort ? ['-c', `model_reasoning_effort=${JSON.stringify(o.effort)}`] : [])];
  return o.resume ? ['exec', 'resume', ...common, o.sessionId, '-'] : ['exec', ...common, '-'];
}

const STOPPED = 'Đã dừng';

export function runTurn(o: TurnOpts): Promise<void> {
  return new Promise(resolve => {
    let ended = false, lastErr = '';
    let limit: LimitInfo | null = null;
    const end = (e: ChatEvent) => { if (!ended) { ended = true; o.onEvent(e); } };
    const t0 = Date.now(); const codex = o.account.engine === 'codex'; const parse = codex ? parseCodexLine : parseLine;
    if (o.signal.aborted) { end({kind: 'error', message: STOPPED}); resolve(); return; }

    let p: ReturnType<typeof spawn>;
    try { p = spawn(codex ? codexBin() : claudeBin(), codex ? codexArgs(o) : turnArgs(o), {cwd: repoRoot(), env: childEnv(o.account), stdio: ['pipe', 'pipe', 'pipe']}); } catch (err) { // e.g. NUL in argv throws synchronously
      end({kind: 'error', message: String(err)}); resolve(); return;
    }
    background(p.pid);
    let killTimer: ReturnType<typeof setTimeout> | undefined;
    const onAbort = () => { p.kill('SIGTERM'); killTimer = setTimeout(() => p.kill('SIGKILL'), 3000); };
    o.signal.addEventListener('abort', onAbort, {once: true});

    p.stdin!.on('error', () => { /* child exited before reading stdin; close/error handlers report it */ });
    p.stdin!.end(o.prompt);

    const outRl = readline.createInterface({input: p.stdout!});
    const errRl = readline.createInterface({input: p.stderr!});
    outRl.on('line', line => {
      const r = parse(line);
      if (!r) return;
      if (r.init) o.onInit?.(r.threadId ?? null);
      if (r.limit) { o.onLimit?.(r.limit); if (r.limit.status === 'rejected') limit = r.limit; }
      if (r.note) lastErr = r.note;
      for (const ev of r.events) if (!ended) o.onEvent(ev);
      if (r.result) {
        const res = r.result;
        if (o.signal.aborted) end({kind: 'error', message: STOPPED});
        else if (!res.isError && !limit) end({kind: 'done', costUsd: res.costUsd, durationMs: res.durationMs ?? Date.now() - t0});
        else end({kind: 'error', message: res.message ?? 'Claude báo lỗi',
          ...((limit || res.http429) && {limit: {account: o.account.name, resetsAt: limit?.resetsAt ?? null}})});
      }
    });
    errRl.on('line', l => { if (l.trim()) lastErr = l.trim(); });

    p.on('error', err => { end({kind: 'error', message: `Không chạy được claude: ${err.message}`}); resolve(); });
    // Wait for both readers to drain so the last stdout line (the result) is never lost to the close event.
    const drained = Promise.all([outRl, errRl].map(rl => new Promise<void>(r => rl.once('close', () => r()))));
    p.on('close', code => {
      void drained.then(() => {
        clearTimeout(killTimer);
        o.signal.removeEventListener('abort', onAbort);
        end(o.signal.aborted ? {kind: 'error', message: STOPPED} : {kind: 'error', message: lastErr || `claude thoát với mã ${code}`,
          ...(limit && {limit: {account: o.account.name, resetsAt: limit.resetsAt}})});
        resolve();
      });
    });
  });
}
