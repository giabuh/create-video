import {randomUUID} from 'node:crypto';
import {spawn} from 'node:child_process';
import {realpathSync, statSync} from 'node:fs';
import {homedir} from 'node:os';
import path from 'node:path';
import {createInterface} from 'node:readline';
import type {ChatAnswer, ChatEvent, LimitInfo} from '../../shared/types.ts';
import {repoRoot} from '../paths.ts';
import {background} from '../resources.ts';
import {childEnv} from './accounts.ts';
import {shellCommand} from './codexStream.ts';
import {RESEARCH_RESUME, RESEARCH_SCOPE, researchCommand, type ProviderTurn, type ResearchScope} from './provider.ts';
import {codexAgents} from './agents.ts';
import {codexBin} from './runner.ts';

type Params = Record<string, any>;
type Terminal = Extract<ChatEvent, {kind: 'done' | 'error'}>;

type RequestEvent = Extract<ChatEvent, {kind: 'request'}>;
type Request = {event: RequestEvent; result: (answer: ChatAnswer) => Params};

function parseMessage(line: string): Params {
  try {
    const msg = JSON.parse(line);
    if (msg && (typeof msg.method === 'string' || msg.id != null)) return msg;
  } catch { /* Never include raw protocol data in chat history. */ }
  throw new Error('Dữ liệu từ Codex không hợp lệ');
}

function userRequest(method: string, p: Params, itemDetail?: string): Request | undefined {
  const id = randomUUID(); // RPC ids are only unique within one server process.
  if (method === 'item/tool/requestUserInput') {
    if (p.questions.some((q: Params) => q.isSecret)) return; // Chat history is persisted.
    const questions = p.questions.map((q: Params) => ({
      id: q.id, text: q.question, options: q.options?.map((option: Params) => option.label),
    }));
    return {
      event: {kind: 'request', id, title: 'Codex cần thêm thông tin', questions},
      result: a => ({answers: Object.fromEntries(questions.map((q: Params) =>
        [q.id, {answers: a.answers?.[q.id] ?? []}]))}),
    };
  }
  if (method === 'item/permissions/requestApproval') {
    const {network, fileSystem} = p.permissions;
    const permissions = {network: network ?? undefined, fileSystem: fileSystem ?? undefined};
    const detail = [p.reason, p.cwd, JSON.stringify(permissions, null, 2)].filter(Boolean).join('\n');
    return {
      event: {kind: 'request', id, title: 'Cấp quyền cho lượt này?', detail},
      result: a => ({permissions: a.allow === true ? permissions : {}, scope: 'turn'}),
    };
  }
  if (method === 'item/commandExecution/requestApproval' || method === 'item/fileChange/requestApproval') {
    const title = method === 'item/fileChange/requestApproval' ? 'Cho phép sửa tệp?'
      : p.kind === 'writeStdin' ? 'Cho phép gửi dữ liệu vào lệnh?' : 'Cho phép chạy lệnh?';
    const detail = [p.reason, p.command ?? itemDetail, p.cwd, p.grantRoot, p.networkApprovalContext && JSON.stringify(p.networkApprovalContext)]
      .filter(Boolean).join('\n');
    return {
      event: {kind: 'request', id, title, detail},
      result: a => ({decision: a.allow === true ? 'accept' : 'decline'}),
    };
  }
}

// Codex shows a shell command as `/bin/bash -lc '<cmd>'`. Unwrap it only when re-quoting gives back the exact
// string, so a quote that ends the wrapper early cannot hide a second command.
function researchShellCommand(command: unknown, scope: ResearchScope | undefined) {
  if (typeof command !== 'string') return false;
  // Live Codex 0.173.0 wraps a command that holds single quotes in double quotes. Inside double quotes only " \ $ and `
  // are special, so the wrapper is unwrapped only when none of them appears and the inner text is taken literally.
  const d = /^\/bin\/bash -lc "([^"\\$`]*)"$/.exec(command);
  if (d) return researchCommand(d[1], scope);
  const m = /^(?:\/(?:usr\/)?bin\/)?(?:ba|z)?sh -lc '([\s\S]*)'$/.exec(command);
  if (!m) return researchCommand(command, scope);
  const inner = m[1].replaceAll("'\\''", "'");
  return inner.replaceAll("'", "'\\''") === m[1] && researchCommand(inner, scope);
}

// A research turn never asks the user: commands follow the source-tool policy, everything else is refused.
function researchAnswer(method: string, p: Params, cwd: string, scope: ResearchScope | undefined): Params | undefined {
  if (method === 'item/commandExecution/requestApproval') {
    const ok = (p.kind ?? 'command') === 'command' && (p.cwd == null || p.cwd === cwd) && researchShellCommand(p.command, scope);
    return {decision: ok ? 'accept' : 'decline'};
  }
  if (method === 'item/fileChange/requestApproval') return {decision: 'decline'};
  if (method === 'item/permissions/requestApproval') return {permissions: {}, scope: 'turn'};
}

// A research thread runs under this permission profile: no network, no writes, and reads only of what the platform
// needs to start a command (`:minimal`) and the directory of the Codex executable, which its sandbox re-executes. The
// repository, the home directory and the source store stay unreadable inside the sandbox; the approved source commands
// run outside it. Plugins and MCP servers run outside the sandbox too, so they are switched off for the thread.
export const RESEARCH_PROFILE = 'reel-research';
const RESEARCH_HINT = 'Shell commands here run in a sandbox that cannot read the repository and has no network. ' +
  'Run each python3 tools/sources.py command with escalated permissions (sandbox_permissions "require_escalated", justification "source tool"); ' +
  'the app approves only the source commands of this request and declines everything else.';
function researchConfig(binDir: string, mcpServers: string[]) {
  return {
    'features.apps': false, 'features.browser_use': false, 'features.computer_use': false, 'features.plugins': false,
    mcp_servers: Object.fromEntries(mcpServers.map(name => [name, {enabled: false}])),
    default_permissions: RESEARCH_PROFILE,
    [`permissions.${RESEARCH_PROFILE}.filesystem`]: {':minimal': 'read', [binDir]: 'read'},
    [`permissions.${RESEARCH_PROFILE}.network`]: {enabled: false},
  };
}

const real = (p: string) => { try { return realpathSync(p); } catch { return path.resolve(p); } };
// The real directory of the Codex executable, found the way spawn finds it (a relative path from cwd). The sandbox may
// read that whole directory, so "/", the home directory, the repository and their parents are refused.
function codexBinDir(env: NodeJS.ProcessEnv, cwd: string): string {
  const bin = codexBin();
  const candidates = bin.includes('/') ? [path.resolve(cwd, bin)] : (env.PATH ?? '').split(path.delimiter).filter(Boolean).map(dir => path.resolve(cwd, dir, bin));
  const notFound = new Error('Không tìm thấy tệp chạy Codex nên không giới hạn được quyền đọc của lượt đọc nguồn');
  for (const candidate of candidates) {
    let dir: string;
    try {
      const file = realpathSync(candidate);
      if (!statSync(file).isFile()) continue;
      dir = path.dirname(file);
    } catch { continue; /* try the next PATH entry */ }
    const covers = (p: string) => p === dir || p.startsWith(dir.endsWith(path.sep) ? dir : dir + path.sep);
    if (covers(real(homedir())) || covers(real(cwd)) || (env.CODEX_HOME && covers(real(env.CODEX_HOME)))) throw notFound;
    return dir;
  }
  throw notFound;
}

function input(text: string, images: string[]) {
  return [{type: 'text', text, text_elements: []}, ...images.map(path => ({type: 'localImage', path}))];
}

// Only public item types are mapped. Raw responses and reasoning never enter chat history.
function itemEvent(item: Params, completed: boolean, streamed?: string): ChatEvent | undefined {
  const {id, type} = item;
  if (type === 'agentMessage' || type === 'plan') {
    if (completed && item.text) return {kind: 'text', text: item.text};
    return;
  }
  const failed = item.status === 'failed' || item.status === 'declined' || item.success === false || !!item.exitCode;
  const tool = (name: string, summary: string, output?: string, detail = summary): ChatEvent => ({
    kind: 'tool', id, name, summary: summary.length > 100 ? summary.slice(0, 99) + '…' : summary,
    status: !completed ? 'running' : failed ? 'error' : 'done',
    detail, output, durationMs: item.durationMs ?? undefined,
  });
  switch (type) {
    case 'commandExecution': {
      const command = shellCommand(item.command);
      const detail = [command, item.cwd, item.exitCode != null && 'Mã thoát: ' + item.exitCode].filter(Boolean).join('\n');
      return tool('Bash', command, item.aggregatedOutput ?? streamed, detail);
    }
    case 'fileChange': {
      const files = item.changes.map((change: Params) => change.path).join(', ');
      const patch = item.changes.map((change: Params) => change.diff).join('\n');
      return tool('Edit', files, patch || streamed);
    }
    case 'mcpToolCall': {
      const text = item.result?.content?.filter((c: Params) => c?.type === 'text').map((c: Params) => c.text).join('\n');
      return tool('MCP', item.server + '.' + item.tool, item.error?.message ?? text ?? streamed);
    }
    case 'webSearch': return tool('Search', item.query);
    case 'imageView': return tool('View', item.path);
    case 'dynamicToolCall': return tool('Tool', item.tool, streamed);
  }
}

function progress(method: string, p: Params, model: string | undefined, outputs: Map<string, string>): ChatEvent | undefined {
  switch (method) {
    case 'item/agentMessage/delta':
    case 'item/plan/delta': return {kind: 'delta', text: p.delta};
    case 'item/started': return itemEvent(p.item, false);
    case 'item/fileChange/patchUpdated': return itemEvent({type: 'fileChange', id: p.itemId, changes: p.changes}, false);
    case 'item/completed': {
      const output = outputs.get(p.item.id);
      outputs.delete(p.item.id);
      return itemEvent(p.item, true, output);
    }
    case 'item/mcpToolCall/progress':
    case 'item/fileChange/outputDelta':
    case 'item/commandExecution/outputDelta': {
      const text = p.delta ?? p.message;
      outputs.set(p.itemId, ((outputs.get(p.itemId) ?? '') + text).slice(-65536));
      return {kind: 'output', id: p.itemId, text};
    }
    case 'turn/plan/updated':
      return {kind: 'plan', steps: p.plan.map((step: Params) => ({text: step.step,
        status: step.status === 'completed' ? 'done' : step.status === 'inProgress' ? 'running' : 'pending'}))};
    case 'thread/tokenUsage/updated': {
      const {total, last, modelContextWindow} = p.tokenUsage;
      return {kind: 'usage', input: total.inputTokens, output: total.outputTokens, cached: total.cachedInputTokens,
        context: last.totalTokens, window: modelContextWindow ?? undefined, model};
    }
  }
}

export async function runCodex(o: ProviderTurn): Promise<void> {
  let result: Terminal;
  try {
    o.signal.throwIfAborted();
    result = await runServer(o);
  } catch (err) {
    result = {kind: 'error', message: err instanceof Error ? err.message : String(err)};
  }
  o.onEvent(o.signal.aborted ? {kind: 'error', message: 'Đã dừng'} : result);
}

async function runServer(o: ProviderTurn): Promise<Terminal> {
  const research = o.access === 'research';
  if (research && o.resume) throw new Error(RESEARCH_RESUME);
  if (research && !o.research) throw new Error(RESEARCH_SCOPE);
  const started = Date.now(), cwd = repoRoot(), env = childEnv(o.account);
  const binDir = research ? codexBinDir(env, cwd) : '';
  const child = spawn(codexBin(), ['app-server'], {cwd, env, stdio: 'pipe'});
  background(child.pid);
  const exited = new Promise<void>(resolve => child.once('close', () => resolve()));
  const lines = createInterface({input: child.stdout});
  const outputs = new Map<string, string>();
  const toolDetails = new Map<string, string>();
  let limit: LimitInfo | undefined;
  function failure(error?: Params): Terminal {
    const message = error?.message || lastError || 'Codex báo lỗi';
    const info = JSON.stringify(error?.codexErrorInfo ?? error?.data);
    if (/usage ?limit|rate ?limit|spendLimitExceeded|\b429\b|quota/i.test(message + ' ' + info)) {
      if (limit?.status !== 'rejected') {
        limit = {status: 'rejected', resetsAt: null, utilization: null, type: null};
        o.onLimit?.(limit);
      }
      return {kind: 'error', message, limit: {account: o.account.name, resetsAt: limit.resetsAt}};
    }
    return {kind: 'error', message};
  }
  let model = o.model;
  let lastError = '', threadId = '', turnId = '';
  child.on('error', err => { lastError = 'Không chạy được Codex. ' + err.message; });
  child.stdin.on('error', err => { lastError = err.message; });
  createInterface({input: child.stderr}).on('line', line => { if (line.trim()) lastError = line.trim(); });
  const send = (message: Params) => child.stdin.write(JSON.stringify(message) + '\n');
  const requests = new Map<string, {rpcId: number | string; result: Request['result']}>();
  const steering = new Map<number, {resolve: () => void; reject: (error: Error) => void}>();
  let nextId = 6, closed = false;
  let interruptTimeout: NodeJS.Timeout | undefined;
  function interrupt() {
    if (!turnId) {
      lines.close();
      return;
    }
    send({id: nextId++, method: 'turn/interrupt', params: {threadId, turnId}});
    interruptTimeout = setTimeout(() => lines.close(), 1500);
  }
  o.signal.addEventListener('abort', interrupt, {once: true});
  function active() {
    if (closed || o.signal.aborted) throw new Error('Lượt trò chuyện đã kết thúc');
  }
  function ready(id: string) {
    if (!id) throw new Error('Codex không trả về mã lượt');
    if (turnId === id) return;
    if (turnId) throw new Error('Codex trả về sai lượt');
    turnId = id;
    o.controls({
      steer: (text, images) => new Promise<void>((resolve, reject) => {
        active();
        const id = nextId++;
        steering.set(id, {resolve, reject});
        send({id, method: 'turn/steer', params: {threadId, expectedTurnId: turnId, input: input(text, images)}});
      }),
      async answer(id, answer) {
        active();
        const request = requests.get(id);
        if (!request) throw new Error('Yêu cầu không còn hiệu lực');
        const response = {id: request.rpcId, result: request.result(answer)};
        requests.delete(id);
        await new Promise<void>((resolve, reject) => {
          child.stdin.write(JSON.stringify(response) + '\n', err => err ? reject(err) : resolve());
        });
      },
    });
  }
  send({id: 1, method: 'initialize', params: {
    clientInfo: {name: 'reel_editor', title: 'Reel', version: '1.0'},
    capabilities: {experimentalApi: true, requiredHumanApproval: true, requestAttestation: false},
  }});
  try {
    for await (const line of lines) {
      if (o.signal.aborted && !turnId) break;
      if (!line.trim()) continue;
      const {id, method, params: p = {}, result, error} = parseMessage(line);
      if (!method) {
        const pending = steering.get(id);
        if (pending) {
          steering.delete(id);
          if (error || result?.turnId !== turnId) pending.reject(new Error(error?.message ?? 'Codex chưa xác nhận chỉ dẫn'));
          else pending.resolve();
          continue;
        }
        // A research thread never falls back to a plain sandbox when Codex refuses its settings.
        if (error && research && (id === 2 || id === 5)) {
          return failure({message: 'Codex không áp dụng được giới hạn quyền cho lượt đọc nguồn nên lượt này đã dừng. Hãy cập nhật Codex. (' + (error.message ?? '') + ')'});
        }
        if (error) return failure(error);
        if (id === 1) {
          send({method: 'initialized'});
          // The thread config can only switch off MCP servers by name, so a research turn reads their names first.
          if (research) send({id: 5, method: 'config/read', params: {cwd}});
          else {
            const sandbox = o.access === 'full' ? 'danger-full-access' : o.access === 'read' ? 'read-only' : 'workspace-write';
            send({id: 2, method: o.resume ? 'thread/resume' : 'thread/start', params: {
              ...(o.resume && {threadId: o.sessionId, excludeTurns: true}),
              cwd, model: o.model, developerInstructions: o.systemAppend, sandbox,
              approvalPolicy: sandbox === 'workspace-write' ? 'on-request' : 'never', approvalsReviewer: 'user',
            }});
          }
        } else if (id === 5) {
          const servers = result?.config?.mcp_servers;
          send({id: 2, method: 'thread/start', params: {
            cwd, model: o.model, developerInstructions: o.systemAppend + '\n' + RESEARCH_HINT,
            approvalPolicy: 'on-request', approvalsReviewer: 'user',
            config: researchConfig(binDir, servers && typeof servers === 'object' ? Object.keys(servers) : []),
          }});
        } else if (id === 2) {
          const policy = result.sandbox?.type, profile = result.activePermissionProfile;
          // A research turn fails closed: exactly the research profile, read-only and without network.
          const wider = research
            ? profile?.id !== RESEARCH_PROFILE || profile.extends != null || policy !== 'readOnly' || result.sandbox.networkAccess !== false
            : policy && o.access !== 'full' && policy !== 'readOnly' && (o.access === 'read' || policy !== 'workspaceWrite');
          if (wider) {
            throw new Error('Codex trả về quyền truy cập rộng hơn yêu cầu');
          }
          model = result.model ?? o.model;
          threadId = result.thread.id;
          if (!threadId || (o.resume && threadId !== o.sessionId)) throw new Error('Codex trả về sai phiên trò chuyện');
          o.onInit?.(threadId);
          if (o.signal.aborted) break;
          send({id: 3, method: 'turn/start', params: {threadId, input: input(o.prompt, o.images), effort: o.effort}});
        } else if (id === 3) {
          ready(result.turn.id);
        }
        continue;
      }
      if (id != null) {
        const current = !o.signal.aborted && threadId && p.threadId === threadId && p.turnId === turnId;
        const policy = current && research ? researchAnswer(method, p, cwd, o.research) : undefined;
        if (policy) {
          send({id, result: policy});
          continue;
        }
        const request = current && !research && userRequest(method, p, toolDetails.get(p.itemId));
        if (!request) {
          send({id, error: {code: -32601, message: 'Yêu cầu không được hỗ trợ'}});
        } else {
          requests.set(request.event.id, {rpcId: id, result: request.result});
          o.onEvent(request.event);
        }
        continue;
      }
      if (method === 'account/rateLimits/updated') {
        const {primary, secondary, limitId, rateLimitReachedType} = p.rateLimits;
        const window = [primary, secondary].filter(Boolean).sort((a, b) => b.usedPercent - a.usedPercent)[0];
        if (window) {
          limit = {status: window.usedPercent >= 100 || rateLimitReachedType ? 'rejected' : 'allowed',
            resetsAt: window.resetsAt ?? null, utilization: window.usedPercent / 100, type: limitId ?? null};
          o.onLimit?.(limit);
        }
        continue;
      }
      // An MCP server runs outside the sandbox: one that still starts ends a research turn.
      if (research && method === 'mcpServer/startupStatus/updated') throw new Error('Codex trả về quyền truy cập rộng hơn yêu cầu');
      if (method === 'warning' && (!p.threadId || p.threadId === threadId)) {
        o.onEvent({kind: 'notice', text: p.message});
        continue;
      }
      if (!threadId || p.threadId !== threadId) continue;
      if (method === 'serverRequest/resolved') {
        for (const [key, request] of requests) if (request.rpcId === p.requestId) {requests.delete(key);o.onEvent({kind:'resolved',id:key,answer:{}})}
        continue;
      }
      if (method === 'turn/started' && !turnId) ready(p.turn.id);
      if (!turnId || (p.turnId ?? p.turn?.id) !== turnId) continue;
      if (method === 'error') {
        if (!p.willRetry) return failure(p.error);
        o.onEvent({kind: 'notice', text: 'Codex đang thử lại. ' + p.error.message});
        continue;
      }
      if (method === 'turn/completed') {
        if (p.turn.status === 'interrupted') throw new Error('Đã dừng');
        if (p.turn.status !== 'completed') return failure(p.turn.error);
        return {kind: 'done', costUsd: null, durationMs: p.turn.durationMs ?? Date.now() - started};
      }
      if (method === 'model/rerouted') model = p.toModel;
      if ((method === 'item/started' || method === 'item/completed') &&
          (p.item?.type === 'collabAgentToolCall' || p.item?.type === 'subAgentActivity')) {
        for (const update of codexAgents(p.item)) o.onEvent(update);
        continue;
      }
      const event = progress(method, p, model, outputs);
      if (event?.kind === 'tool' && event.id) {
        if (event.status === 'running') toolDetails.set(event.id, event.detail ?? event.summary);
        else toolDetails.delete(event.id);
      }
      if (event) o.onEvent(event);
    }
    return failure({message: lastError || 'Codex đã đóng kết nối'});
  } finally {
    closed = true;
    clearTimeout(interruptTimeout);
    o.signal.removeEventListener('abort', interrupt);
    for (const pending of steering.values()) pending.reject(new Error('Codex chưa xác nhận chỉ dẫn'));
    steering.clear();
    requests.clear();
    child.stdin.end();
    // EOF lets app-server flush the thread before the service resumes it.
    const force = setTimeout(() => {
      child.kill('SIGKILL');
      child.stdout.destroy();
      child.stderr.destroy();
      child.stdin.destroy();
    }, 750);
    await exited;
    clearTimeout(force);
  }
}
