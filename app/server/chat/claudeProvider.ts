import {spawn, type ChildProcessWithoutNullStreams} from 'node:child_process';
import {randomUUID} from 'node:crypto';
import path from 'node:path';
import readline from 'node:readline';
import type {ChatAnswer, ChatEvent, ChatQuestion} from '../../shared/types.ts';
import {repoRoot} from '../paths.ts';
import {background} from '../resources.ts';
import {childEnv} from './accounts.ts';
import {promptWithImages} from './images.ts';
import {RESEARCH_DENIED, RESEARCH_RESUME, RESEARCH_SCOPE, researchCommand, type ProviderTurn, type ResearchScope} from './provider.ts';
import {claudeAgentEvents} from './agents.ts';
import {claudeBin} from './runner.ts';
import {parseLine, toolSummary} from './stream.ts';

const readTools = ['Read', 'Glob', 'Grep', 'AskUserQuestion', 'TodoWrite'];
// Research turns get no pre-allowed rule: every call reaches the permission callback, which answers by policy.
const researchTools = ['Bash', 'WebSearch'];
const quote = (s: string) => "'" + s.replaceAll("'", "'\\''") + "'";
/** The shell command of the research PreToolUse hook (researchHook.ts), run with this server's node. */
// A hook that cannot start exits 2, which blocks the call instead of letting it through.
export const researchHookCommand = (scope: ResearchScope) =>
  [process.execPath, path.join(import.meta.dirname, 'researchHook.ts'), JSON.stringify(scope)].map(quote).join(' ') + ' || exit 2';
// Read-only commands skip the permission callback in the CLI; the hook refuses them first (checked with CLI 2.1.346).
const researchSettings = (scope: ResearchScope) =>
  JSON.stringify({hooks: {PreToolUse: [{matcher: 'Bash', hooks: [{type: 'command', command: researchHookCommand(scope)}]}]}});

function args(o: ProviderTurn): string[] {
  if (!o.sessionId || [o.sessionId, o.model, o.effort].some(v => v?.startsWith('-'))) {
    throw new Error('Tham số phiên Claude không hợp lệ');
  }
  if (o.access === 'research' && o.resume) throw new Error(RESEARCH_RESUME);
  if (o.access === 'research' && !o.research) throw new Error(RESEARCH_SCOPE);
  const tools = o.access === 'read' ? readTools : o.access === 'research' ? researchTools : null;
  return ['-p', '--verbose', '--input-format', 'stream-json', '--output-format', 'stream-json',
    '--include-partial-messages', '--replay-user-messages', '--permission-prompt-tool', 'stdio',
    '--permission-mode', o.access === 'full' ? 'bypassPermissions' : 'manual',
    ...(tools ? ['--restricted', '--strict-mcp-config', '--tools', tools.join(',')] : []),
    ...(o.access === 'research' && o.research ? ['--settings', researchSettings(o.research)] : []),
    // Deny rules hold under bypassPermissions. Source text is read through tools/sources.py, never the Read tool.
    ...(o.access === 'full' ? ['--disallowedTools', `Read(/${repoRoot()}/library/sources/**)`] : []),
    o.resume ? '--resume' : '--session-id', o.sessionId, '--append-system-prompt', o.systemAppend,
    ...(o.model ? ['--model', o.model] : []), ...(o.effort ? ['--effort', o.effort] : [])];
}

function user(session_id: string, prompt: string, images: string[]) {
  return {type: 'user', session_id, uuid: randomUUID(), parent_tool_use_id: null,
    message: {role: 'user', content: promptWithImages(prompt, images)}};
}

type Obj = Record<string, unknown>;
const object = (v: unknown): Obj | undefined =>
  v && typeof v === 'object' && !Array.isArray(v) ? v as Obj : undefined;

function decode(line: string) {
  try { return object(JSON.parse(line)); } catch { return undefined; }
}

type Pending = {input: Obj; questions?: ChatQuestion[]};

function questionsFor(input: Obj): ChatQuestion[] {
  if (!Array.isArray(input.questions)) return [];
  return input.questions.flatMap((value, i) => {
    const q = object(value);
    if (typeof q?.question !== 'string') return [];
    const options = Array.isArray(q.options) ? q.options.map(v => object(v)?.label).filter((s): s is string => typeof s === 'string') : [];
    return [{id: String(i), text: q.question, options, multiple: q.multiSelect === true}];
  });
}

function decision({input, questions}: Pending, answer: ChatAnswer): Obj {
  const deny = {behavior: 'deny', message: 'Người dùng từ chối'};
  if (!questions) return answer.allow === true ? {behavior: 'allow', updatedInput: input} : deny;
  if (answer.allow === false || !answer.answers || !questions.length) return deny;
  const answers: Record<string, string> = Object.create(null);
  for (const q of questions) {
    const values = answer.answers[q.id];
    if (!Array.isArray(values) || !values.length || (!q.multiple && values.length > 1) ||
        !values.every(v => typeof v === 'string' && v.trim())) throw new Error('Câu trả lời chưa hợp lệ');
    answers[q.text] = values.join(', ');
  }
  return {behavior: 'allow', updatedInput: {...input, answers}};
}

function response(request_id: string, decision: Obj) {
  return {type: 'control_response', response: {subtype: 'success', request_id, response: decision}};
}

type Tool = Extract<ChatEvent, {kind: 'tool'}>;
type Plan = Extract<ChatEvent, {kind: 'plan'}>;

function toolOutput(content: unknown) {
  if (typeof content === 'string') return content;
  if (!Array.isArray(content)) return '';
  return content.map(object).flatMap(b => b?.type === 'text' && typeof b.text === 'string' ? [b.text] : []).join('\n');
}

const count = (v: unknown) => typeof v === 'number' && Number.isFinite(v) ? v : undefined;
function trackUsage(emit: ProviderTurn['onEvent']) {
  let model: string | undefined, context: number | undefined;
  return (msg: Obj) => {
    if (msg.parent_tool_use_id != null) return;
    const assistant = msg.type === 'assistant' ? object(msg.message) : undefined;
    const usage = object(assistant?.usage ?? msg.usage);
    const models = object(msg.modelUsage);
    if (typeof assistant?.model === 'string') model = assistant.model;
    model ??= Object.keys(models ?? {})[0];
    const stats = model && models ? object(models[model]) : undefined;
    if (!usage && !stats) return;
    const input = count(usage?.input_tokens ?? stats?.inputTokens);
    const output = count(usage?.output_tokens ?? stats?.outputTokens);
    const cached = count(usage?.cache_read_input_tokens ?? stats?.cacheReadInputTokens);
    if (assistant && input != null) context = input + (output ?? 0) + (cached ?? 0) + (count(usage?.cache_creation_input_tokens) ?? 0);
    emit({kind: 'usage', model, input, output, cached, context, window: count(stats?.contextWindow)});
  };
}

type Step = Plan['steps'][number];
function stepStatus(status: unknown): Step['status'] {
  return status === 'completed' ? 'done' : status === 'in_progress' ? 'running' : 'pending';
}

function activity(emit: ProviderTurn['onEvent']) {
  const tools = new Map<string, Tool & {start: number; input: Obj}>();
  const tasks = new Map<string, Step>();
  const agents = claudeAgentEvents(emit);
  return (msg: Obj) => {
    if (agents.record(msg)) return;
    const toolId = msg.tool_use_id;
    if (msg.type === 'tool_progress' || (msg.type === 'system' && msg.subtype === 'task_progress')) {
      if (typeof toolId !== 'string') return;
      const tool = tools.get(toolId);
      const seconds = msg.elapsed_time_seconds;
      if (tool && typeof seconds === 'number') tool.durationMs = Math.round(seconds * 1000);
      const text = msg.description ?? msg.text ?? (typeof seconds === 'number' ? `Đã chạy ${seconds} giây` : undefined);
      if (typeof text === 'string') emit({kind: 'output', id: toolId, text});
      return;
    }
    const content = object(msg.message)?.content;
    if (!Array.isArray(content)) return;
    for (const b of content.map(object)) {
      if (!b) continue;
      if (msg.type === 'assistant' && b.type === 'text' && typeof b.text === 'string' && b.text) {
        emit({kind: 'text', text: b.text});
      } else if (msg.type === 'assistant' && b.type === 'tool_use' && typeof b.id === 'string' && typeof b.name === 'string') {
        const input = object(b.input) ?? {};
        const summary = b.name === 'Skill' && typeof input.skill === 'string' ? `Đang dùng skill ${input.skill}` : toolSummary(input);
        const tool: Tool = {kind: 'tool', id: b.id, name: b.name, summary, detail: JSON.stringify(input, null, 2).slice(0, 16000), status: 'running'};
        tools.set(b.id, {...tool, input, start: Date.now()});
        if (b.name === 'Agent' || b.name === 'Task') {
          agents.start(tool, input);
          continue;
        }
        emit(tool);
        if (b.name === 'TodoWrite' && Array.isArray(input.todos)) {
          const steps: Plan['steps'] = [];
          for (const todo of input.todos.map(object)) {
            if (typeof todo?.content === 'string') steps.push({text: todo.content, status: stepStatus(todo.status)});
          }
          emit({kind: 'plan', steps});
        }
      } else if (msg.type === 'user' && b.type === 'tool_result' && typeof b.tool_use_id === 'string') {
        const id = b.tool_use_id;
        const running = tools.get(id);
        tools.delete(id);
        const output = toolOutput(b.content).slice(0, 32000);
        const status = b.is_error ? 'error' : 'done';
        if (!running) {
          emit({kind: 'tool', name: '?', summary: '', id, status, output});
          continue;
        }
        const {start, input, ...tool} = running;
        if (tool.name === 'Agent' || tool.name === 'Task') {
          agents.result(id, input, !!b.is_error, output);
          continue;
        }
        emit({...tool, status, output, durationMs: tool.durationMs ?? Date.now() - start});
        if (b.is_error) continue;
        if (tool.name === 'TaskCreate' && typeof input.subject === 'string') {
          const taskId = object(object(msg.tool_use_result)?.task)?.id ?? /^Task #(\d+) created/.exec(output)?.[1];
          if (typeof taskId !== 'string') continue;
          tasks.set(taskId, {text: input.subject, status: 'pending'});
        } else if (tool.name === 'TaskUpdate' && typeof input.taskId === 'string') {
          const old = tasks.get(input.taskId);
          const text = typeof input.subject === 'string' ? input.subject : old?.text;
          if (!text) continue;
          if (input.status === 'deleted') tasks.delete(input.taskId);
          else tasks.set(input.taskId, {text, status: input.status ? stepStatus(input.status) : old?.status ?? 'pending'});
        } else continue;
        emit({kind: 'plan', steps: [...tasks.values()]});
      }
    }
  };
}

export async function runClaude(o: ProviderTurn): Promise<void> {
  const stopped = {kind: 'error', message: 'Đã dừng'} as const;
  if (o.signal.aborted) return o.onEvent(stopped);
  const start = Date.now();
  let child: ChildProcessWithoutNullStreams;
  try {
    // Each app turn owns a short-lived CLI process. Detached tasks are killed when it exits.
    child = spawn(claudeBin(), args(o), {cwd: repoRoot(), env: {...childEnv(o.account), CLAUDE_CODE_DISABLE_BACKGROUND_TASKS: '1'}});
    background(child.pid);
  } catch (err) {
    return o.onEvent({kind: 'error', message: `Không chạy được Claude: ${err}`});
  }
  type Terminal = Extract<ChatEvent, {kind: 'done' | 'error'}>;
  let terminal: Terminal | undefined;
  let awaitingReplay: NodeJS.Timeout | undefined;
  let previousResult: Terminal | undefined;
  let awaitingContent: NodeJS.Timeout | undefined;
  let contentSeen = false;
  let textSeen = false;
  let lastError = '';
  let limit: {account: string; resetsAt: number | null} | undefined;
  readline.createInterface({input: child.stderr}).on('line', line => {
    if (line.trim()) lastError = line.trim().slice(-4000);
  });
  child.stdin.on('error', () => { /* close reports early exit */ });
  const closed = new Promise<number | null>(resolve => child.once('close', resolve));
  const stdout = readline.createInterface({input: child.stdout});
  child.on('error', err => {
    lastError = `Không chạy được Claude: ${err.message}`;
    stdout.close();
  });
  // A successful pipe write only means queued. The CLI echoes the user UUID on acceptance.
  const followups = new Map<string, {resolve(): void; reject(err: Error): void}>();
  const record = activity(o.onEvent);
  const usage = trackUsage(o.onEvent);
  const pending = new Map<string, Pending>();
  const send = (message: Obj) => new Promise<void>((resolve, reject) => {
    child.stdin.write(JSON.stringify(message) + '\n', err => err ? reject(err) : resolve());
  });
  let terminate: NodeJS.Timeout | undefined, kill: NodeJS.Timeout | undefined;
  function shutdown(graceMs: number) {
    if (terminate) return;
    clearTimeout(awaitingReplay);
    child.stdin.end();
    terminate = setTimeout(() => child.kill('SIGTERM'), graceMs);
    kill = setTimeout(() => child.kill('SIGKILL'), graceMs + 1500);
  }
  function finish(result: Terminal, graceMs = 3000) {
    if (terminal) return;
    terminal = result;
    shutdown(graceMs);
  }
  const interrupt = () => {
    if (terminal) return;
    void send({type: 'control_request', request_id: randomUUID(), request: {subtype: 'interrupt'}}).catch(() => {});
    finish(stopped, 750);
  };
  o.signal.addEventListener('abort', interrupt, {once: true});
  void send(user(o.sessionId, o.prompt, o.images)).catch(() => shutdown(750));
  try {
    o.controls({
      async answer(id, answer) {
        const request = pending.get(id);
        if (!request || terminal) throw new Error('Yêu cầu không còn hiệu lực');
        const reply = decision(request, answer);
        pending.delete(id);
        await send(response(id, reply));
      },
      async steer(prompt, images) {
        if (terminal || o.signal.aborted || !child.stdin.writable) throw new Error('Lượt trò chuyện đã kết thúc');
        const next = user(o.sessionId, prompt, images);
        return new Promise<void>((resolve, reject) => {
          followups.set(next.uuid, {resolve, reject});
          void send(next).catch(err => { followups.delete(next.uuid); reject(err); });
        });
      },
    });
    for await (const line of stdout) {
      if (terminal) continue;
      const msg = decode(line);
      if (!msg) continue;
      if (msg.parent_tool_use_id == null && msg.type === 'assistant') {
        const blocks = object(msg.message)?.content;
        if (Array.isArray(blocks)) {
          textSeen ||= blocks.some(b => object(b)?.type === 'text' && !!object(b)?.text);
          contentSeen ||= textSeen || blocks.some(b => object(b)?.type === 'tool_use');
        }
      }
      if (msg.type === 'control_request' || contentSeen) clearTimeout(awaitingContent);
      // On resume, a previous background task can emit its own empty success
      // before the user's new prompt has been answered. Keep stdin open.
      const totals = object(msg.usage);
      if (msg.type === 'result' && msg.subtype === 'success' && !msg.is_error && !limit &&
          !contentSeen && !msg.result && totals?.input_tokens === 0 && totals.output_tokens === 0) {
        if (!awaitingContent) awaitingContent = setTimeout(() => {
          finish({kind: 'error', message: 'Claude chưa trả lời sau thông báo nền. Hãy gửi lại tin nhắn.'});
        }, 90000);
        lastError = 'Claude kết thúc mà chưa trả lời. Hãy gửi lại tin nhắn.';
        continue;
      }
      if (msg.type === 'user' && msg.parent_tool_use_id == null && typeof msg.uuid === 'string') {
        if (followups.has(msg.uuid)) {
          clearTimeout(awaitingReplay);
          previousResult = undefined;
          followups.get(msg.uuid)?.resolve();
        }
        followups.delete(msg.uuid);
      }
      const id = msg.request_id, req = object(msg.request);
      if (msg.type === 'control_cancel_request' && typeof id === 'string') {
        if(pending.delete(id))o.onEvent({kind:'resolved',id,answer:{}});
        continue;
      }
      if (msg.type === 'control_request' && typeof id === 'string') {
        if (req?.subtype !== 'can_use_tool') {
          await send({type: 'control_response', response: {subtype: 'error', request_id: id, error: 'Yêu cầu không được hỗ trợ'}});
          continue;
        }
        const input = object(req.input);
        if (o.access === 'research') {
          // Answered by server policy only: a research turn never asks the user, so nothing it reads can be approved.
          const command = req.tool_name === 'Bash' && input?.run_in_background !== true ? input?.command : undefined;
          const reply = req.tool_name === 'WebSearch' && input ? {behavior: 'allow', updatedInput: input}
            : researchCommand(command, o.research) ? {behavior: 'allow', updatedInput: {command}} : {behavior: 'deny', message: RESEARCH_DENIED};
          await send(response(id, reply));
          continue;
        }
        if (!input || typeof req.tool_name !== 'string' || (o.access === 'read' && !readTools.includes(req.tool_name))) {
          await send(response(id, {behavior: 'deny', message: 'Công cụ không được phép trong chế độ này'}));
          continue;
        }
        const questions = req.tool_name === 'AskUserQuestion' ? questionsFor(input) : undefined;
        pending.set(id, {input, questions});
        o.onEvent(questions ? {kind: 'request', id, title: 'Claude cần bạn trả lời', questions}
          : {kind: 'request', id, title: `Cho phép Claude dùng ${req.tool_name}?`, detail: JSON.stringify(input, null, 2)});
        continue;
      }
      if (msg.type === 'assistant' || msg.type === 'result') usage(msg);
      if (msg.type === 'assistant' || msg.type === 'user' || msg.type === 'tool_progress' || ['task_started', 'task_progress', 'task_notification'].includes(String(msg.subtype))) {
        record(msg);
        continue;
      }
      const parsed = parseLine(line);
      if (!parsed) continue;
      if (parsed.init) o.onInit?.(null);
      if (parsed.limit) {
        o.onLimit?.(parsed.limit);
        if (parsed.limit.status === 'rejected') limit = {account: o.account.name, resetsAt: parsed.limit.resetsAt};
      }
      for (const event of parsed.events) o.onEvent(event);
      const r = parsed.result;
      if (r) {
        if (r.http429) limit ??= {account: o.account.name, resetsAt: null};
        if (r.isError || limit) {
          const message = (r.isError && r.message) || (limit ? 'Đã hết hạn mức Claude' : 'Claude báo lỗi');
          finish({kind: 'error', message, limit});
        } else {
          if (!textSeen && typeof msg.result === 'string' && msg.result.trim()) o.onEvent({kind:'text',text:msg.result});
          const done: Terminal = {kind: 'done', costUsd: r.costUsd, durationMs: r.durationMs ?? Date.now() - start};
          if (!followups.size) finish(done);
          else {
            // The result may belong to the preceding prompt. Give a queued replay time to arrive.
            previousResult = done;
            clearTimeout(awaitingReplay);
            awaitingReplay = setTimeout(() => finish(done), 1000);
          }
        }
      }
    }
  } catch (err) {
    lastError = `Lỗi giao tiếp với Claude: ${err}`;
  }
  shutdown(750);
  for (const ticket of followups.values()) ticket.reject(new Error('Claude chưa xác nhận tin nhắn'));
  pending.clear();
  const code = await closed;
  clearTimeout(awaitingContent);
  clearTimeout(terminate);
  clearTimeout(kill);
  o.signal.removeEventListener('abort', interrupt);
  o.onEvent(terminal ?? previousResult ?? {kind: 'error', message: lastError || `Claude thoát với mã ${code}`, limit});
}
