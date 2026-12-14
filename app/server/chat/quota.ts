import {execFile, spawn} from 'node:child_process';
import {readFile} from 'node:fs/promises';
import {createInterface} from 'node:readline';
import path from 'node:path';
import {promisify} from 'node:util';
import type {ChatQuota, QuotaWindow} from '../../shared/types.ts';
import {childEnv, claudeHome, listAccounts, type Account} from './accounts.ts';
import {claudeBin, codexBin} from './runner.ts';
import {repoRoot} from '../paths.ts';
import {background} from '../resources.ts';

const run = promisify(execFile);
const ttl = 180_000;
type Data = Record<string, unknown>;
function obj(value: unknown): Data {
  return value && typeof value === 'object' ? (value as Data) : {};
}
function bucket(used: unknown, reset: unknown): QuotaWindow | null {
  const usedPercent = typeof used === 'number' && Number.isFinite(used) ? Math.min(100, Math.max(0, used)) : null;
  const epoch = typeof reset === 'string' ? Date.parse(reset) / 1000 : reset;
  const resetsAt = typeof epoch === 'number' && Number.isFinite(epoch) && epoch > 0 ? Math.floor(epoch) : null;
  return usedPercent === null && resetsAt === null ? null : {used: usedPercent, resetsAt};
}

// /usage is a native, non-persistent status command. Take only numeric windows
// from its structured cache, never CLI output, chat transcripts or auth tokens.
export function claudeQuota(raw: unknown): ChatQuota | null {
  const config = obj(raw),
    cache = obj(config.cachedUsageUtilization);
  if (cache.accountUuid && cache.accountUuid !== obj(config.oauthAccount).accountUuid) return null;
  const data = obj(cache.utilization);
  const parse = (v: unknown) => bucket(obj(v).utilization_precise ?? obj(v).utilization, obj(v).resets_at);
  const fiveHour = parse(data.five_hour),
    week = parse(data.seven_day);
  if ((!fiveHour && !week) || typeof cache.fetchedAtMs !== 'number') return null;
  return {fiveHour, week, fetchedAt: cache.fetchedAtMs};
}
async function readClaude(account: Account, refresh: boolean) {
  const file = path.join(account.configDir ?? claudeHome(), '.claude.json');
  const cached = () =>
    readFile(file, 'utf8')
      .then((t) => claudeQuota(JSON.parse(t)))
      .catch(() => null);
  const before = await cached();
  if (!refresh && before && Date.now() - before.fetchedAt < ttl && !expired(before)) return before;
  const cmd = run(
    claudeBin(),
    ['--no-session-persistence', '--restricted', '--strict-mcp-config', '--setting-sources', '', '--tools', '', '--', '/usage'],
    {cwd: repoRoot(), env: childEnv(account), timeout: 12_000, maxBuffer: 256 * 1024, killSignal: 'SIGKILL'},
  );
  cmd.child.stdin?.end();
  await cmd.catch(() => null);
  return cached();
}

export function codexQuota(raw: unknown): ChatQuota | null {
  const data = obj(raw);
  const limits = obj(obj(data.rateLimitsByLimitId).codex ?? data.rateLimits);
  if (limits.limitId && limits.limitId !== 'codex') return null;
  let fiveHour: QuotaWindow | null = null,
    week: QuotaWindow | null = null;
  for (const value of [limits.primary, limits.secondary]) {
    const w = obj(value),
      window = bucket(w.usedPercent, w.resetsAt);
    if (w.windowDurationMins === 300) fiveHour = window;
    if (w.windowDurationMins === 10080) week = window;
  }
  return fiveHour || week ? {fiveHour, week, fetchedAt: Date.now()} : null;
}

// A read-only account RPC. No thread or inference turn is created.
async function readCodex(account: Account): Promise<ChatQuota | null> {
  const child = spawn(codexBin(), ['app-server'], {cwd: repoRoot(), env: childEnv(account), stdio: ['pipe', 'pipe', 'ignore']});
  background(child.pid);
  const lines = createInterface({input: child.stdout});
  const stop = () => {
    lines.close();
    child.stdin.end();
    child.kill();
  };
  child.on('error', stop);
  child.stdin.on('error', () => lines.close());
  const timeout = setTimeout(() => {
    stop();
    child.kill('SIGKILL');
  }, 12_000);
  const send = (message: unknown) => child.stdin.write(JSON.stringify(message) + '\n');
  try {
    send({method: 'initialize', id: 1, params: {clientInfo: {name: 'reel_studio', version: '1'}}});
    for await (const line of lines) {
      const m = JSON.parse(line);
      if (m.error) return null;
      if (m.id === 1) {
        send({method: 'initialized'});
        send({method: 'account/rateLimits/read', id: 2, params: {excludeResetCreditDetails: true}});
      } else if (m.id === 2) return codexQuota(m.result);
    }
    return null;
  } finally {
    clearTimeout(timeout);
    stop();
  }
}

const expired = (q: ChatQuota) => [q.fiveHour, q.week].some((w) => w?.resetsAt != null && w.resetsAt * 1000 <= Date.now());
export function createQuotaReader() {
  const cache = new Map<string, {at: number; value: Promise<ChatQuota>}>();
  return async (name: string, refresh = false) => {
    const account = (await listAccounts()).find((a) => a.name === name);
    if (!account) return null;
    const old = cache.get(name);
    const now = Date.now();
    if (old && now - old.at < ttl) {
      const current = await old.value;
      if (!expired(current) && (now - old.at < 15000 || (!refresh && !current.stale))) return current;
    }
    const value = (account.engine === 'claude' ? readClaude(account, refresh) : readCodex(account))
      .catch(() => null)
      .then(async (q) => {
        const result = q ?? (await old?.value) ?? {fiveHour: null, week: null, fetchedAt: now};
        return {...result, stale: !q || Date.now() - result.fetchedAt > ttl};
      });
    cache.set(name, {at: now, value});
    return value;
  };
}
