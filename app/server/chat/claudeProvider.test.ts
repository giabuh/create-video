import path from 'node:path';
import {afterEach, beforeEach, expect, it, vi} from 'vitest';
import type {ChatEvent, LimitInfo} from '../../shared/types.ts';
import type {ProviderControls, ProviderTurn} from './provider.ts';
import {spawnSync} from 'node:child_process';
import {researchHookCommand, runClaude} from './claudeProvider.ts';
import {researchCommand} from './provider.ts';

const SCOPE = {slug: 'p1', files: ['/chat/a.pdf']};

beforeEach(() => {
  vi.stubEnv('REEL_CLAUDE_BIN', path.join(import.meta.dirname, 'fixtures/claude-peer.mjs'));
  vi.stubEnv('CLAUDECODE', '1');
});
afterEach(() => vi.unstubAllEnvs());

async function turn(prompt: string, options: Partial<ProviderTurn> = {}) {
  const events: ChatEvent[] = [], limits: LimitInfo[] = [], inits: (string | null)[] = [];
  let controls!: ProviderControls;
  await runClaude({
    sessionId: '11111111-1111-4111-8111-111111111111', resume: false, prompt, systemAppend: 'ctx',
    account: {name: 'claude2', engine: 'claude', configDir: '/test-account'}, access: 'workspace',
    images: [], signal: new AbortController().signal, controls: c => { controls = c; },
    onLimit: l => limits.push(l), onInit: id => inits.push(id), ...options,
    onEvent: e => { events.push(e); options.onEvent?.(e); },
  });
  expect(events.filter(e => e.kind === 'done' || e.kind === 'error')).toEqual([events.at(-1)]);
  return {events, controls, limits, inits};
}

it('streams a resumed workspace turn with the selected account, settings and image paths', async () => {
  const {events, inits} = await turn('echo thử', {resume: true, model: 'test-model', effort: 'high', images: ['/img/a b.png']});
  expect(inits).toEqual([null]);
  expect(events).toEqual([
    {kind: 'delta', text: 'echo'},
    {kind: 'text', text: 'echo thử\n\nAttached images (open each file to look at it):\n- /img/a b.png'},
    {kind: 'done', costUsd: 0.01, durationMs: 190},
  ]);
});

it('asks before running a command, grants only that invocation and denies by default', async () => {
  let api!: ProviderControls;
  const replies: Promise<void>[] = [];
  const {events} = await turn('permissions', {
    controls: c => { api = c; },
    onEvent: e => {
      if (e.kind === 'request') replies.push(api.answer(e.id, e.id === 'yes' ? {allow: true} : {}));
    },
  });
  await Promise.all(replies);
  expect(events).toEqual([
    expect.objectContaining({kind: 'request', id: 'yes', title: expect.stringContaining('Bash'), detail: expect.stringContaining('ls projects')}),
    expect.objectContaining({kind: 'request', id: 'no'}),
    expect.objectContaining({kind: 'done'}),
  ]);
  await expect(api.answer('yes', {allow: true})).rejects.toThrow();
});

it('round-trips multiple choices and free text by question, including in read mode', async () => {
  let api!: ProviderControls;
  const {events} = await turn('questions', {
    access: 'read', controls: c => { api = c; },
    onEvent: e => {
      if (e.kind === 'request' && e.questions) {
        const [color, name] = e.questions;
        void api.answer(e.id, {answers: {[color.id]: ['Đỏ', 'Cam'], [name.id]: ['Khác']}});
      }
    },
  });
  expect(events[0]).toMatchObject({kind: 'request', id: 'ask', questions: [
    {text: 'Màu?', multiple: true, options: ['Đỏ', 'Cam']}, {text: 'Tên?', multiple: false, options: ['A', 'B']},
  ]});
  expect(events.at(-1)?.kind).toBe('done');
});

it.each(['read', 'full'] as const)('enforces %s access even if the peer asks for a write', async access => {
  const {events} = await turn(access, {access});
  expect(events).toEqual([expect.objectContaining({kind: 'done'})]);
});

it('runs a research turn with Bash and WebSearch only, answering every tool call by server policy', async () => {
  const {events} = await turn('research', {access: 'research', research: SCOPE});
  expect(events.some(e => e.kind === 'request')).toBe(false);
  expect(events.slice(-2)).toEqual([{kind: 'text', text: 'Đã lưu nguồn'}, expect.objectContaining({kind: 'done'})]);
});

it('never resumes a session in a research turn', async () => {
  const {events, inits} = await turn('research', {access: 'research', research: SCOPE, resume: true});
  expect(inits).toEqual([]);
  expect(events).toEqual([{kind: 'error', message: expect.stringContaining('Không chạy được Claude')}]);
});

it('surfaces an unknown CLI flag as the provider error', async () => {
  vi.stubEnv('TEST_UNKNOWN_FLAG', '1');
  const {events} = await turn('research', {access: 'research', research: SCOPE});
  expect(events).toEqual([{kind: 'error', message: expect.stringContaining("unknown option '--restricted'")}]);
});

it.each([
  ['cat README.md', false], ['ls', false], ['node tools/capture.mjs', false], ['python3 tools/sources.py list; ls', false],
  ["python3 tools/sources.py find s1 'tỷ lệ'", true], ['python3 tools/sources.py claims projects/p1', true],
  ['python3 tools/sources.py claims projects/p2', false], ['python3 tools/sources.py add /chat/a.pdf', true], ['python3 tools/sources.py add /chat/b.pdf', false],
])('the research hook refuses read-only commands before the CLI runs them (%s)', (command, allowed) => {
  const run = (input: string) => spawnSync('/bin/sh', ['-c', researchHookCommand(SCOPE)], {input, encoding: 'utf8'});
  const hook = run(JSON.stringify({hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: {command}}));
  expect(hook.status).toBe(0);
  if (allowed) expect(hook.stdout).toBe('');
  else expect(JSON.parse(hook.stdout).hookSpecificOutput).toMatchObject({hookEventName: 'PreToolUse', permissionDecision: 'deny'});
  expect(JSON.parse(run('not json').stdout).hookSpecificOutput.permissionDecision).toBe('deny');
  const unscoped = spawnSync('/bin/sh', ['-c', researchHookCommand(SCOPE).replace(/'\{.*\}'/, "'null'")],
    {input: JSON.stringify({tool_name: 'Bash', tool_input: {command}}), encoding: 'utf8'});
  expect(JSON.parse(unscoped.stdout).hookSpecificOutput.permissionDecision).toBe('deny');
});

it('refuses a research turn without a scope', async () => {
  const {events} = await turn('research', {access: 'research'});
  expect(events).toEqual([{kind: 'error', message: expect.stringContaining('thiếu dự án')}]);
});

it('accepts only the source tool with plain or single-quoted arguments within the turn scope', () => {
  expect(researchCommand("python3 tools/sources.py show s1 --page 2", SCOPE)).toBe(true);
  expect(researchCommand("python3 tools/sources.py claims projects/p1  ", SCOPE)).toBe(true);
  expect(researchCommand("python3 tools/sources.py add 'https://news.example.org/bai-viet?id=1&x=2'", SCOPE)).toBe(true);
  expect(researchCommand('python3 tools/sources.py claims projects/p1', undefined)).toBe(false);
  expect(researchCommand('python3 tools/sources.py claims projects/p2', {slug: 'p2', files: []})).toBe(true);
  // control characters never pass inside a quoted argument (a NUL cannot be an argv word, a tab is not a space)
  for (const ch of ['\0', '\t', '\x1b', '\x7f']) expect(researchCommand(`python3 tools/sources.py find s1 'a${ch}b'`, SCOPE)).toBe(false);
  for (const bad of ['node tools/capture.mjs', 'python3 tools/sources.py', 'python3 tools/sources.pyx list', 'python3 tools/sources.py link projects/p1 c1 hook',
    "python3 tools/sources.py find s1 'a\nb'", 'python3 tools/sources.py find s1 ~/x', 'python3 tools/sources.py find s1 `id`', '  python3 tools/sources.py list', 42])
    expect(researchCommand(bad, SCOPE)).toBe(false);
  for (const bad of ['add /chat/a.pdfx', 'add /chat', "add 'file:/chat/a.pdf'", 'add javascript:alert(1)', 'add https://', 'add /etc/passwd', 'add projects/p1/script.json'])
    expect(researchCommand('python3 tools/sources.py ' + bad, SCOPE)).toBe(false);
});

it.each(['follow', 'lost'])('only acknowledges a live follow-up on its own replay (%s)', async prompt => {
  let api!: ProviderControls;
  let accepted: Promise<boolean> | undefined;
  const {events} = await turn(prompt, {
    controls: c => { api = c; },
    onInit: () => { accepted = api.steer('tiếp', ['/images/2.png']).then(() => true, () => false); },
  });
  expect(await accepted).toBe(prompt === 'follow');
  expect(events).toEqual([expect.objectContaining({kind: 'done'})]);
  await expect(api.steer('muộn', [])).rejects.toThrow();
});

it('tracks concurrent tools, plan, progress and final output without private blocks', async () => {
  const {events} = await turn('tools');
  expect(events).toContainEqual({kind: 'plan', steps: [
    {text: 'Đọc', status: 'done'}, {text: 'Đổi', status: 'running'}, {text: 'Xem', status: 'pending'},
  ]});
  expect(events).toContainEqual(expect.objectContaining({kind: 'tool', id: 'b', status: 'running', name: 'Bash', summary: 'npm test'}));
  expect(events).toContainEqual({kind: 'output', id: 'b', text: 'Đang kiểm tra'});
  expect(events).toContainEqual(expect.objectContaining({kind: 'tool', id: 'b', status: 'error', output: 'failed', durationMs: 3000}));
  expect(events).toContainEqual(expect.objectContaining({kind: 'tool', id: 'todo', status: 'done', output: 'updated'}));
  expect(JSON.stringify(events)).not.toContain('hidden');
});

it('reports last-call context separately from cumulative usage and ignores duplicate results', async () => {
  const {events} = await turn('usage');
  expect(events.filter(e => e.kind === 'usage')).toEqual([
    expect.objectContaining({model: 'model-a', input: 10, output: 4, cached: 15, context: 31}),
    expect.objectContaining({model: 'model-a', input: 30, output: 14, cached: 25, context: 31, window: 200000}),
  ]);
});

it('interrupts via stdio and treats even a racing success as stopped', async () => {
  const ac = new AbortController();
  const {events} = await turn('interrupt', {signal: ac.signal, onInit: () => ac.abort()});
  expect(events).toEqual([{kind: 'error', message: 'Đã dừng'}]);
});

it.each(['limit', 'crash'])('preserves quota information on %s', async prompt => {
  const {events, limits} = await turn(prompt);
  expect(limits[0]).toMatchObject({status: 'rejected', utilization: 1});
  expect(events).toEqual([{kind: 'error', message: prompt === 'limit' ? 'Hết lượt' : 'failed',
    limit: {account: 'claude2', resetsAt: 1795514400}}]);
});

it.each(['invalid', 'missing', 'aborted'])('finishes once on %s startup', async problem => {
  if (problem === 'missing') vi.stubEnv('REEL_CLAUDE_BIN', '/no-such-claude');
  const {events, inits} = await turn('unused', problem === 'aborted'
    ? {signal: AbortSignal.abort()} : {systemAppend: problem === 'invalid' ? 'bad\0argument' : 'ctx'});
  expect(inits).toEqual([]);
  expect(events).toEqual([expect.objectContaining({kind: 'error'})]);
});

it('rejects cancelled permissions and responds to unsupported controls without granting access', async () => {
  let api!: ProviderControls, accepted: Promise<boolean> | undefined;
  const {events} = await turn('cancel', {
    controls: c => { api = c; },
    onEvent: e => {
      if (e.kind === 'text') accepted = api.answer('old', {allow: true}).then(() => true, () => false);
    },
  });
  expect(await accepted).toBe(false);
  expect(events.at(-1)?.kind).toBe('done');
  expect(events).toContainEqual({kind:'resolved', id:'old',answer:{}});
});

it('keeps reading if the previous result crosses an in-flight follow-up', async () => {
  let api!: ProviderControls, accepted: Promise<boolean> | undefined;
  const {events} = await turn('between', {
    controls: c => { api = c; },
    onInit: () => { accepted = api.steer('tiếp', []).then(() => true, () => false); },
  });
  expect(await accepted).toBe(true);
  expect(events).toEqual([{kind: 'text', text: 'Đã nhận'}, expect.objectContaining({kind: 'done', durationMs: 321})]);
});

it('closes stdin if the CLI stops producing output without a result', async () => {
  const {events} = await turn('eof');
  expect(events).toEqual([expect.objectContaining({kind: 'error'})]);
});

it('shows only confirmed changes to the Claude task list', async () => {
  const {events} = await turn('tasks');
  expect(events.filter(e => e.kind === 'plan')).toEqual([
    {kind: 'plan', steps: [{text: 'Dựng cảnh', status: 'pending'}]},
    {kind: 'plan', steps: [{text: 'Dựng cảnh', status: 'running'}]},
  ]);
});

it('rejects a CLI flag passed as a resume ID before launching', async () => {
  const {events, inits} = await turn('permissions', {resume: true, sessionId: '--dangerously-skip-permissions'});
  expect(inits).toEqual([]);
  expect(events).toEqual([expect.objectContaining({kind: 'error'})]);
});

it('ignores empty background results and separates child activity from the main reply', async () => {
  const {events} = await turn('resumed-with-notification', {resume:true,access:'full'});
  expect(events.at(-1)).toMatchObject({kind:'done',durationMs:321});
  expect(events.filter(e=>e.kind==='text')).toEqual([{kind:'text',text:'Đã nhận câu hỏi'}]);
  expect(events).toContainEqual(expect.objectContaining({kind:'tool',id:'task',agent:expect.objectContaining({state:'running',action:'Read · script.json'})}));
  expect(events).toContainEqual(expect.objectContaining({kind:'tool',status:'done',output:'Đã dựng'}));
  expect(JSON.stringify(events)).not.toContain('private');
});
