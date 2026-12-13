import {constants} from 'node:fs';
import {lstat, open, readdir} from 'node:fs/promises';
import path from 'node:path';
import type {AgentActivity, AgentLog, ChatEvent} from '../../shared/types.ts';
import {repoRoot} from '../paths.ts';
import {claudeHome} from './accounts.ts';

type Tool = Extract<ChatEvent, {kind: 'tool'}>;
type State = AgentActivity['state'];
type Data = Record<string, unknown>;
const obj = (value: unknown): Data => (value && typeof value === 'object' ? (value as Data) : {});
const short = (v: unknown) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, 180) || undefined : undefined);
const status = (state: State): Tool['status'] =>
  state === 'error' ? 'error' : state === 'running' || state === 'starting' ? 'running' : 'done';

// Only surface provider-reported activity. Never pass through a child prompt, reasoning or raw protocol envelope.
export function codexAgents(item: Data): Tool[] {
  if (item.type === 'subAgentActivity' && typeof item.agentThreadId === 'string') {
    const state: State = item.kind === 'completed' ? 'done' : item.kind === 'interrupted' ? 'stopped' : 'running';
    const name = short(item.agentPath)?.split('/').filter(Boolean).pop();
    return [
      {
        kind: 'tool',
        name: 'Agent',
        summary: name ?? '',
        id: 'agent:' + item.agentThreadId,
        status: status(state),
        agent: {state, ...(name && {role: name}), ...(short(item.model) && {model: short(item.model)})},
      },
    ];
  }
  if (item.type !== 'collabAgentToolCall') return [];
  const agents = obj(item.agentsStates);
  const ids = new Set([...(Array.isArray(item.receiverThreadIds) ? item.receiverThreadIds : []), ...Object.keys(agents)]);
  const states: Record<string, State> = {
    pendingInit: 'starting',
    running: 'running',
    completed: 'done',
    interrupted: 'stopped',
    shutdown: 'stopped',
    errored: 'error',
    notFound: 'unknown',
  };
  if (!ids.size && item.tool === 'spawnAgent' && item.status === 'failed')
    return [
      {
        kind: 'tool',
        name: 'Agent',
        id: 'spawn:' + item.id,
        summary: 'Không khởi chạy được',
        status: 'error',
        agent: {state: 'error'},
      },
    ];
  return [...ids]
    .filter((id) => typeof id === 'string' && id)
    .map((id): Tool => {
      const reported = obj(agents[id]);
      const key = String(reported.status);
      const state = Object.hasOwn(states, key)
        ? states[key]
        : item.status === 'failed'
          ? 'error'
          : item.tool === 'spawnAgent'
            ? 'starting'
            : 'unknown';
      const result = state === 'done' || state === 'error' ? short(reported.message) : undefined;
      return {
        kind: 'tool',
        id: 'agent:' + id,
        name: 'Agent',
        summary: '',
        status: status(state),
        ...(result && {output: result}),
        agent: {state, ...(short(item.model) && {model: short(item.model)})},
      };
    });
}

export function claudeAgentEvents(emit: (e: Tool) => void) {
  const active = new Map<string, Tool>();
  const tasks = new Map<string, string>();
  function update(id: string, state: State, action?: string, output?: string) {
    const tool = active.get(id);
    if (!tool?.agent) return;
    const next: Tool = {
      ...tool,
      status: status(state),
      agent: {...tool.agent, state, ...(action && {action})},
      ...(output && {output}),
    };
    active.set(id, next);
    emit(next);
  }
  return {
    start(tool: Tool, input: Data) {
      const agent: AgentActivity = {state: 'starting', role: short(input.subagent_type), model: short(input.model)};
      const next: Tool = {...tool, detail: undefined, agent, summary: short(input.description) ?? short(input.name) ?? ''};
      active.set(tool.id!, next);
      emit(next);
    },
    result(id: string, input: Data, failed: boolean, output: string) {
      const background =
        input.run_in_background === true || /async agent launched|agent launched in the background/i.test(output);
      const current = active.get(id)?.agent?.state;
      if (current === 'done' || current === 'error' || current === 'stopped') return;
      update(
        id,
        failed ? 'error' : background ? 'running' : 'done',
        undefined,
        background ? undefined : output.split(/\nagentId:/i)[0].slice(0, 4000),
      );
    },
    record(msg: Data) {
      if (typeof msg.parent_tool_use_id === 'string') {
        const blocks = obj(msg.message).content;
        if (msg.type === 'assistant' && Array.isArray(blocks))
          for (const raw of blocks) {
            const b = obj(raw);
            if (b.type === 'tool_use' && typeof b.name === 'string') update(msg.parent_tool_use_id, 'running', actionLabel(b));
          }
        return true;
      }
      if (msg.type !== 'system' || !['task_started', 'task_progress', 'task_notification'].includes(String(msg.subtype)))
        return false;
      const key = typeof msg.task_id === 'string' ? msg.task_id : undefined;
      const id = typeof msg.tool_use_id === 'string' ? msg.tool_use_id : key && tasks.get(key);
      if (!id || !active.has(id)) return false;
      if (key) tasks.set(key, id);
      if (msg.subtype === 'task_notification') {
        const state =
          msg.status === 'completed'
            ? 'done'
            : msg.status === 'failed'
              ? 'error'
              : msg.status === 'stopped'
                ? 'stopped'
                : 'unknown';
        update(id, state, undefined, short(msg.summary));
      } else update(id, 'running', short(msg.description) ?? short(msg.last_tool_name));
      return true;
    },
  };
}

function actionLabel(block: Data) {
  const input = obj(block.input);
  // File names give context without logging full commands, environment values or file contents.
  const files =
    typeof input.command === 'string'
      ? [...new Set(input.command.match(/[\w-]+\.(?:tsx?|jsx?|md|json|py|wav|mp4|png|css)\b/gi) ?? [])].slice(0, 3).join(', ')
      : '';
  const label =
    short(input.description) ?? (typeof input.file_path === 'string' ? short(path.basename(input.file_path)) : short(files));
  return [short(block.name), label].filter(Boolean).join(' · ');
}

// Load only on expansion and only the tail of the session's own agent transcript.
async function tail(file: string, limit: number) {
  const handle = await open(file, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const stat = await handle.stat();
    if (!stat.isFile()) return '';
    const buffer = Buffer.alloc(Math.min(limit, stat.size));
    const {bytesRead} = await handle.read(buffer, 0, buffer.length, Math.max(0, stat.size - limit));
    const text = buffer.toString('utf8', 0, bytesRead);
    return stat.size > limit ? text.slice(text.indexOf('\n') + 1) : text;
  } finally {
    await handle.close();
  }
}

export async function agentLog(chatId: string, toolId: string): Promise<AgentLog | null> {
  if (!/^[a-f0-9-]{36}$/i.test(chatId) || !/^[-\w]{1,180}$/.test(toolId)) return null;
  const project = path.join(claudeHome(), '.claude', 'projects', repoRoot().replace(/[^a-zA-Z0-9]/g, '-'));
  const folder = path.join(project, chatId, 'subagents');
  for (const dir of [project, path.join(project, chatId), folder])
    if (!(await lstat(dir).catch(() => null))?.isDirectory()) return null;
  for (const name of await readdir(folder)) {
    if (!/^agent-[a-z0-9_-]+\.meta\.json$/i.test(name)) continue;
    let meta: Data;
    try {
      meta = obj(JSON.parse(await tail(path.join(folder, name), 8192)));
    } catch {
      continue;
    }
    if (meta.toolUseId !== toolId) continue;
    const log: AgentLog = {role: short(meta.agentType), model: short(meta.model), actions: []};
    const content = await tail(path.join(folder, name.replace('.meta.json', '.jsonl')), 1024 * 1024).catch(() => '');
    const index = new Map<string, AgentLog['actions'][number]>();
    for (const line of content.split('\n')) {
      if (!line) continue;
      let row: Data;
      try {
        row = obj(JSON.parse(line));
      } catch {
        continue;
      }
      if (row.sessionId !== chatId || !['user', 'assistant'].includes(String(row.type))) continue;
      const msg = obj(row.message);
      if (row.type === 'assistant') log.outcome = msg.stop_reason === 'end_turn' ? 'done' : undefined;
      if (!Array.isArray(msg.content)) continue;
      for (const raw of msg.content) {
        const b = obj(raw);
        if (row.type === 'assistant' && b.type === 'tool_use' && typeof b.id === 'string' && typeof b.name === 'string') {
          const entry: AgentLog['actions'][number] = {name: actionLabel(b), at: short(row.timestamp), state: 'sent'};
          index.set(b.id, entry);
        } else if (row.type === 'user' && b.type === 'tool_result' && typeof b.tool_use_id === 'string') {
          const entry = index.get(b.tool_use_id);
          if (entry) entry.state = b.is_error ? 'error' : 'done';
        }
      }
    }
    log.actions = [...index.values()].slice(-20);
    // Stopped background tasks are reported on resume in the parent session.
    const task = name.slice('agent-'.length, -'.meta.json'.length);
    const parent = log.outcome ? '' : await tail(path.join(project, chatId + '.jsonl'), 4 * 1024 * 1024).catch(() => '');
    for (const line of parent.split('\n')) {
      if (!line.includes('<task-id>' + task + '</task-id>')) continue;
      try {
        const row = obj(JSON.parse(line));
        const text = obj(row.message).content;
        if (
          row.type !== 'user' ||
          row.sessionId !== chatId ||
          typeof text !== 'string' ||
          !text.startsWith('<task-notification>')
        )
          continue;
        const state = /<status>(completed|stopped|failed)<\/status>/.exec(text)?.[1];
        if (state) log.outcome = state === 'completed' ? 'done' : state === 'stopped' ? 'stopped' : 'error';
      } catch {
        /* partial line */
      }
    }
    return log;
  }
  return null;
}
