import {chmod, copyFile, mkdir, mkdtemp} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {afterEach, beforeEach, expect, it, vi} from 'vitest';
import type {ChatEvent, LimitInfo} from '../../shared/types.ts';
import type {ProviderControls, ProviderTurn} from './provider.ts';
import {runCodex} from './codexProvider.ts';

beforeEach(() => {
  vi.stubEnv('REEL_CODEX_BIN', path.join(import.meta.dirname, 'fixtures/codex-app-server.mjs'));
  vi.stubEnv('CLAUDECODE', 'strip-me');
});
afterEach(() => { vi.unstubAllEnvs(); });

const SCOPE = {slug: 'p1', files: ['/chat/a.pdf']};

async function turn(prompt: string, options: Partial<ProviderTurn> = {}) {
  const events: ChatEvent[] = [], limits: LimitInfo[] = [], threads: (string | null)[] = [];
  let controls: ProviderControls | undefined;
  await runCodex({
    prompt, sessionId: '', resume: false, account: {engine: 'codex', name: 'codex', configDir: null},
    signal: new AbortController().signal, systemAppend: 'Cảnh "mở đầu"\nDòng 2', access: 'workspace', images: [],
    ...options,
    onEvent(e) { events.push(e); options.onEvent?.(e); },
    controls(c) { controls = c; options.controls?.(c); },
    onInit: id => threads.push(id), onLimit: l => limits.push(l),
  });
  expect(events.filter(e => e.kind === 'error' || e.kind === 'done')).toHaveLength(1);
  return {events, threads, limits, controls};
}

it('starts a workspace thread with local images and streams only public messages from this turn', async () => {
  const result = await turn('Xin chào', {model: 'test-model', effort: 'high', images: ['/media/cảnh 1.png']});
  expect(result.events).toEqual([
    {kind: 'delta', text: 'Xin'},
    {kind: 'text', text: 'Xin chào'},
    {kind: 'done', durationMs: 80, costUsd: null},
  ]);
  expect(result.threads).toEqual(['thread-1']);
});

it.each(['read', 'full'] as const)('resumes the specified thread with %s access and CLI model defaults', async access => {
  vi.stubEnv('TEST_RESUME_AS', access);
  const result = await turn('Tiếp tục', {resume: true, sessionId: 'saved', access});
  expect(result.events).toEqual([{kind: 'done', durationMs: 80, costUsd: null}]);
  expect(result.threads).toEqual(['saved']);
});

it('matches concurrent steering replies by id, rejecting unconfirmed and late input', async () => {
  let outcomes: Promise<PromiseSettledResult<void>[]> | undefined;
  const result = await turn('steer', {controls(c) {
    outcomes = Promise.allSettled([c.steer('Sửa', ['/media/2.png']), c.steer('Sai', []), c.steer('Muộn', [])]);
  }});
  expect(result.events.at(-1)?.kind).toBe('done');
  expect(await outcomes).toEqual([
    {status: 'fulfilled', value: undefined},
    {status: 'rejected', reason: new Error('Lượt đã đổi')},
    {status: 'rejected', reason: expect.any(Error)},
  ]);
  await expect(result.controls!.steer('Muộn', [])).rejects.toThrow();
});

it('answers a multi-question request once using the original RPC and question ids', async () => {
  let controls!: ProviderControls, response: Promise<void> | undefined;
  const {events} = await turn('questions', {
    controls(c) { controls = c; },
    onEvent(e) {
      if (e.kind === 'request') response = controls.answer(e.id, {answers: {size: ['Dọc'], name: ['Ánh']}});
    },
  });
  expect(events).toEqual([
    {kind: 'request', id: expect.any(String), title: expect.any(String), questions: [
      {id: 'size', text: 'Chọn khổ?', options: ['Dọc']}, {id: 'name', text: 'Tên gì?'},
    ]},
    {kind: 'done', costUsd: null, durationMs: 80},
  ]);
  await expect(response).resolves.toBeUndefined();
  await expect(controls.answer((events[0] as {id: string}).id, {})).rejects.toThrow();
});

it('makes one-time approval decisions and grants only the requested permissions for this turn', async () => {
  let controls!: ProviderControls;
  const responses: Promise<void>[] = [];
  const {events} = await turn('approvals', {
    controls(c) { controls = c; },
    onEvent(e) {
      if (e.kind === 'request') responses.push(controls.answer(e.id, {allow: responses.length % 2 === 0}));
    },
  });
  await Promise.all(responses);
  expect(events.map(e => e.kind)).toEqual(['request', 'request', 'request', 'request', 'done']);
  expect(events[0]).toMatchObject({detail: expect.stringContaining('npm test')});
  expect(events[1]).toMatchObject({detail: expect.stringContaining('/thư mục')});
  expect(events[2]).toMatchObject({detail: expect.stringContaining('network')});
});

it('streams the plan, command output, durable results, tool progress and context usage', async () => {
  const {events} = await turn('progress');
  expect(events).toMatchObject([
    {kind: 'plan', steps: [{text: 'Đọc', status: 'done'}, {text: 'Chạy', status: 'running'}, {text: 'Sửa', status: 'pending'}]},
    {kind: 'tool', id: 'c', name: 'Bash', summary: 'npm test', status: 'running'},
    {kind: 'output', id: 'c', text: 'lỗi'},
    {kind: 'tool', id: 'c', status: 'error', output: 'lỗi 2', durationMs: 16, detail: expect.stringContaining('2')},
    {kind: 'tool', id: 'f', name: 'Edit', summary: 'a.ts', status: 'done'},
    {kind: 'output', id: 'mcp', text: 'Đang tải'},
    {kind: 'tool', id: 'mcp', name: 'MCP', summary: 'lib.read', status: 'done'},
    {kind: 'usage', input: 80, output: 20, cached: 30, context: 40, window: 10000, model: 'default'},
    {kind: 'done'},
  ]);
});

it('interrupts the active turn, draining its final command result before reporting a single stop', async () => {
  const ac = new AbortController();
  const {events} = await turn('interrupt', {signal: ac.signal, onEvent(e) {
    if (e.kind === 'tool' && e.status === 'running') ac.abort();
  }});
  expect(events).toMatchObject([
    {kind: 'tool', status: 'running'}, {kind: 'tool', status: 'error', output: 'Đã hủy'},
    {kind: 'error', message: 'Đã dừng'},
  ]);
});

it('surfaces retry progress and reports the exhausted account window once on failure', async () => {
  const {events, limits} = await turn('limited');
  expect(events).toEqual([
    {kind: 'notice', text: expect.stringContaining('Mất kết nối')},
    {kind: 'error', message: 'Hết hạn mức', limit: {account: 'codex', resetsAt: 25}},
  ]);
  expect(limits.at(-1)).toMatchObject({status: 'rejected', utilization: 1, resetsAt: 25});
});

it('refuses to send input when the effective sandbox is broader than requested', async () => {
  vi.stubEnv('TEST_SANDBOX', 'dangerFullAccess');
  const {events, threads} = await turn('Riêng tư');
  expect(events).toEqual([{kind: 'error', message: expect.stringContaining('quyền')}]);
  expect(threads).toEqual([]);
});

it('runs a research turn under the research profile on a new thread and answers approvals by policy without asking', async () => {
  vi.stubEnv('TEST_ACCESS', 'research');
  const {events, threads} = await turn('research', {access: 'research', research: SCOPE});
  expect(events.some(e => e.kind === 'request')).toBe(false);
  expect(events).toEqual([{kind: 'text', text: 'Đã lưu nguồn'}, {kind: 'done', durationMs: 80, costUsd: null}]);
  expect(threads).toEqual(['thread-1']);
});

it.each(['workspaceWrite', 'network', 'missing', 'profile', 'none', 'extends'])('stops a research turn when the thread reports %s', async sandbox => {
  vi.stubEnv('TEST_ACCESS', 'research');
  vi.stubEnv('TEST_SANDBOX', sandbox);
  const {events, threads} = await turn('research', {access: 'research', research: SCOPE});
  expect(events).toEqual([{kind: 'error', message: 'Codex trả về quyền truy cập rộng hơn yêu cầu'}]);
  expect(threads).toEqual([]);
});

it('stops a research turn when an MCP server starts', async () => {
  vi.stubEnv('TEST_ACCESS', 'research');
  vi.stubEnv('TEST_MCP', '1');
  const {events, threads} = await turn('research', {access: 'research', research: SCOPE});
  expect(events).toEqual([{kind: 'error', message: 'Codex trả về quyền truy cập rộng hơn yêu cầu'}]);
  expect(threads).toEqual([]);
});

it('never starts a research turn when the Codex executable cannot be found', async () => {
  vi.stubEnv('REEL_CODEX_BIN', '/missing-test-bin/codex');
  const {events, threads} = await turn('research', {access: 'research', research: SCOPE});
  expect(events).toEqual([{kind: 'error', message: expect.stringContaining('Không tìm thấy tệp chạy Codex')}]);
  expect(threads).toEqual([]);
});

// The sandbox may read the whole directory of the Codex executable, so it must not be the home or repository tree.
async function placeBin(dir: string, name = 'codex') {
  await mkdir(dir, {recursive: true});
  const file = path.join(dir, name);
  await copyFile(path.join(import.meta.dirname, 'fixtures/codex-app-server.mjs'), file);
  await chmod(file, 0o755);
  return file;
}

it.each(['home', 'repo', 'repo parent'])('refuses a research turn when the Codex executable sits in the %s directory', async where => {
  const tmp = await mkdtemp(path.join(tmpdir(), 'reel-bin-'));
  vi.stubEnv('HOME', path.join(tmp, 'home'));
  vi.stubEnv('REEL_ROOT', path.join(tmp, 'repo'));
  await mkdir(path.join(tmp, 'home'), {recursive: true});
  await mkdir(path.join(tmp, 'repo'), {recursive: true});
  vi.stubEnv('REEL_CODEX_BIN', await placeBin(where === 'home' ? path.join(tmp, 'home') : where === 'repo' ? path.join(tmp, 'repo') : tmp));
  vi.stubEnv('TEST_ACCESS', 'research');
  const {events, threads} = await turn('research', {access: 'research', research: SCOPE});
  expect(events).toEqual([{kind: 'error', message: expect.stringContaining('Không tìm thấy tệp chạy Codex')}]);
  expect(threads).toEqual([]);
});

it('resolves a relative Codex path under the repository and accepts a normal bin directory', async () => {
  const tmp = await mkdtemp(path.join(tmpdir(), 'reel-bin-'));
  vi.stubEnv('REEL_ROOT', tmp);
  await placeBin(path.join(tmp, 'bin'), 'codex-app-server.mjs');
  vi.stubEnv('REEL_CODEX_BIN', 'bin/codex-app-server.mjs');
  vi.stubEnv('TEST_ACCESS', 'research');
  const {events, threads} = await turn('research', {access: 'research', research: SCOPE});
  expect(events).toEqual([{kind: 'text', text: 'Đã lưu nguồn'}, {kind: 'done', durationMs: 80, costUsd: null}]);
  expect(threads).toEqual(['thread-1']);
});

it('never resumes a thread in a research turn', async () => {
  const {events, threads} = await turn('research', {access: 'research', research: SCOPE, resume: true, sessionId: 'saved'});
  expect(events).toEqual([{kind: 'error', message: expect.stringContaining('phiên')}]);
  expect(threads).toEqual([]);
});

it('ends a research turn in Vietnamese when Codex rejects the profile, without falling back', async () => {
  vi.stubEnv('TEST_ACCESS', 'research');
  vi.stubEnv('TEST_UNKNOWN_FLAG', '1');
  const {events, threads} = await turn('research', {access: 'research', research: SCOPE});
  expect(events).toEqual([{kind: 'error', message: expect.stringMatching(/^Codex không áp dụng được giới hạn quyền cho lượt đọc nguồn.*unknown configuration key: default_permissions/)}]);
  expect(threads).toEqual([]);
});

it.each([
  ['crash', 'Codex mất kết nối'],
  ['broken', 'Dữ liệu từ Codex không hợp lệ'],
])('reports %s as a single terminal error', async (prompt, message) => {
  expect((await turn(prompt)).events).toEqual([{kind: 'error', message}]);
});

it('reports a missing CLI without rejecting and never starts an already cancelled turn', async () => {
  vi.stubEnv('REEL_CODEX_BIN', '/missing-test-bin/codex');
  expect((await turn('x')).events).toEqual([{kind: 'error', message: expect.stringContaining('Không chạy được Codex')}]);
  expect((await turn('x', {signal: AbortSignal.abort()})).events).toEqual([{kind: 'error', message: 'Đã dừng'}]);
});

it('rejects stale replies and keeps secret prompts out of persisted events', async () => {
  let controls!: ProviderControls, id = '', stale: Promise<void> | undefined;
  const {events} = await turn('stale', {
    controls(c) { controls = c; },
    onEvent(e) {
      if (e.kind === 'request') id = e.id;
      if (e.kind === 'text') stale = expect(controls.answer(id, {})).rejects.toThrow();
    },
  });
  expect(events.map(e => e.kind)).toEqual(['request', 'resolved','text', 'done']);
  await stale;
});

it('shows the proposed file change when the approval request only references the item id', async () => {
  let controls!: ProviderControls;
  const {events} = await turn('patch', {
    controls(c) { controls = c; },
    onEvent(e) { if (e.kind === 'request') void controls.answer(e.id, {allow: false}); },
  });
  expect(events.find(e => e.kind === 'request')).toMatchObject({detail: expect.stringContaining('storyboard.json')});
  expect(events.at(-2)).toMatchObject({kind: 'tool', id: 'edit', status: 'error'});
});

it('tracks collab tools and activity on the same child without exposing the prompt',async()=>{
  const {events}=await turn('agents');
  const tools=events.filter(e=>e.kind==='tool');
  expect(tools.map(t=>t.id)).toEqual(['agent:child','agent:child','agent:child']);
  expect(tools[1].summary).toBe('editor');
  expect(tools[2]).toMatchObject({agent:{state:'done'},output:'Đã kiểm tra'});
  expect(JSON.stringify(events)).not.toContain('private');
});
