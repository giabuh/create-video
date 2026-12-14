#!/usr/bin/env node
import assert from 'node:assert/strict';
import {realpathSync} from 'node:fs';
import path from 'node:path';
import {createInterface} from 'node:readline';
import {fileURLToPath} from 'node:url';

setTimeout(() => { console.error('Peer timed out'); process.exit(1); }, 1800).unref();
const send = msg => console.log(JSON.stringify(msg));
const resume = process.env.TEST_RESUME_AS;
const research = process.env.TEST_ACCESS === 'research';
const threadId = resume ? 'saved' : 'thread-1', turnId = 'turn-1';
const notify = (method, params) => send({method, params: {threadId, turnId, ...params}});
const complete = (status = 'completed', error = null) =>
  notify('turn/completed', {turn: {id: turnId, status, durationMs: 80, error, items: []}});
const message = text => notify('item/completed', {item: {id: 'm', type: 'agentMessage', text}});
const lines = createInterface({input: process.stdin})[Symbol.asyncIterator]();
async function receive(method) {
  const {value} = await lines.next();
  const msg = JSON.parse(value);
  assert.equal(msg.method, method);
  return msg;
}
const reply = (req, result) => send({id: req.id, result});

assert.equal(process.argv[2], 'app-server');
assert.equal(process.env.CLAUDECODE, undefined);
const init = await receive('initialize');
assert.ok(init.params.clientInfo.name);
reply(init, {userAgent: 'test'});
await receive('initialized');
if (research) {
  const read = await receive('config/read');
  assert.deepEqual(read.params, {cwd: process.cwd()});
  reply(read, {config: {model: 'm', mcp_servers: {docs: {command: 'docs'}, 'web.tools': {url: 'http://x'}}}, origins: {}});
}
const thread = await receive(resume ? 'thread/resume' : 'thread/start');
assert.equal(thread.params.cwd, process.cwd());
if (research) assert.match(thread.params.developerInstructions, /^Cảnh "mở đầu"\nDòng 2\n.*"require_escalated"/);
else assert.equal(thread.params.developerInstructions, 'Cảnh "mở đầu"\nDòng 2');
if (resume) {
  assert.equal(thread.params.threadId, 'saved');
  assert.equal(thread.params.model, undefined);
} else assert.equal(thread.params.threadId, undefined);
if (research) {
  // The sandbox may only see what a command needs to start and the directory of the Codex executable (this file here).
  const binDir = path.dirname(realpathSync(fileURLToPath(import.meta.url)));
  assert.equal(thread.params.sandbox, undefined);
  assert.equal(thread.params.approvalPolicy, 'on-request');
  assert.equal(thread.params.approvalsReviewer, 'user');
  assert.deepEqual(thread.params.config, {
    'features.apps': false, 'features.browser_use': false, 'features.computer_use': false, 'features.plugins': false,
    mcp_servers: {docs: {enabled: false}, 'web.tools': {enabled: false}},
    default_permissions: 'reel-research',
    'permissions.reel-research.filesystem': {':minimal': 'read', [binDir]: 'read'},
    'permissions.reel-research.network': {enabled: false},
  });
  if (process.env.TEST_UNKNOWN_FLAG) {
    send({id: thread.id, error: {code: -32600, message: 'unknown configuration key: default_permissions'}});
    process.exit(0);
  }
  const readOnly = {type: 'readOnly', networkAccess: false}, own = {id: 'reel-research', extends: null};
  const reports = {
    workspaceWrite: [{type: 'workspaceWrite', networkAccess: false}, own], network: [{type: 'readOnly', networkAccess: true}, own],
    missing: [undefined, own], profile: [readOnly, {id: ':workspace', extends: null}], none: [readOnly, undefined],
    extends: [readOnly, {id: 'reel-research', extends: ':read-only'}],
  };
  const [sandbox, profile] = reports[process.env.TEST_SANDBOX] ?? [readOnly, own];
  if (process.env.TEST_MCP) send({method: 'mcpServer/startupStatus/updated', params: {threadId, name: 'docs', status: 'starting'}});
  reply(thread, {thread: {id: threadId}, model: 'default', sandbox, activePermissionProfile: profile});
} else {
  assert.equal(thread.params.config, undefined);
  assert.equal(thread.params.sandbox, resume === 'read' ? 'read-only' : resume === 'full' ? 'danger-full-access' : 'workspace-write');
  assert.equal(thread.params.approvalPolicy, resume ? 'never' : 'on-request');
  reply(thread, {thread: {id: threadId}, model: thread.params.model ?? 'default',
    sandbox: {type: process.env.TEST_SANDBOX ?? (resume === 'read' ? 'readOnly' : resume === 'full' ? 'dangerFullAccess' : 'workspaceWrite')}});
}
if (process.env.TEST_SANDBOX || process.env.TEST_MCP) {
  const extra = await lines.next();
  if (!extra.done) message('Unexpected input');
  process.exit(0);
}
const start = await receive('turn/start');
assert.equal(start.params.threadId, threadId);
reply(start, {turn: {id: turnId, status: 'inProgress', items: []}});
const prompt = start.params.input[0].text;
if (prompt === 'agents') {
  notify('item/completed',{item:{type:'collabAgentToolCall',id:'start',tool:'spawnAgent',receiverThreadIds:['child'],prompt:'private',agentsStates:{child:{status:'running'}}}});
  notify('item/completed',{item:{type:'subAgentActivity',id:'event',kind:'started',agentThreadId:'child',agentPath:'/root/editor'}});
  notify('item/completed',{item:{type:'collabAgentToolCall',id:'wait',tool:'wait',receiverThreadIds:['child'],agentsStates:{child:{status:'completed',message:'Đã kiểm tra'}}}});
}
if (prompt === 'crash') {
  console.error('Codex mất kết nối');
  process.exit(1);
}
if (prompt === 'broken') {
  console.log('{bad-json');
  process.exit(1);
}
if (prompt === 'Xin chào') {
  assert.equal(thread.params.model, 'test-model');
  assert.equal(start.params.effort, 'high');
  assert.deepEqual(start.params.input, [
    {type: 'text', text: prompt, text_elements: []}, {type: 'localImage', path: '/media/cảnh 1.png'},
  ]);
  notify('item/reasoning/textDelta', {itemId: 'r', delta: 'private'});
  notify('item/completed', {item: {type: 'reasoning', id: 'r', summary: ['private']}});
  notify('item/agentMessage/delta', {threadId: 'other', itemId: 'm', delta: 'foreign'});
  notify('item/agentMessage/delta', {turnId: 'old', itemId: 'm', delta: 'old'});
  notify('item/agentMessage/delta', {itemId: 'm', delta: 'Xin'});
  message(prompt);
}
if (prompt === 'steer') {
  const first = await receive('turn/steer');
  assert.deepEqual(first.params, {threadId, expectedTurnId: turnId, input: [
    {type: 'text', text: 'Sửa', text_elements: []}, {type: 'localImage', path: '/media/2.png'},
  ]});
  const second = await receive('turn/steer');
  send({id: second.id, error: {code: -32602, message: 'Lượt đã đổi'}});
  reply(first, {turnId});
  await receive('turn/steer'); // No acknowledgement before completion.
}
if (prompt === 'questions') {
  send({id: 0, method: 'item/tool/requestUserInput', params: {threadId, turnId, itemId: 'q', isBlocking: true,
    questions: [
      {id: 'size', header: 'Khổ', question: 'Chọn khổ?', options: [{label: 'Dọc', description: '9:16'}]},
      {id: 'name', header: 'Tên', question: 'Tên gì?', options: null},
    ]}});
  assert.deepEqual(await receive(), {id: 0, result: {answers: {size: {answers: ['Dọc']}, name: {answers: ['Ánh']}}}});
}
if (prompt === 'approvals') {
  const request = async (id, item, params, result) => {
    send({id, method: 'item/' + item + '/requestApproval', params: {threadId, turnId, itemId: 'tool', ...params}});
    assert.deepEqual(await receive(), {id, result});
  };
  await request('cmd', 'commandExecution', {command: 'npm test', reason: 'Kiểm tra'}, {decision: 'accept'});
  await request(2, 'fileChange', {grantRoot: '/thư mục'}, {decision: 'decline'});
  const permissions = {network: {enabled: true}, fileSystem: null};
  await request(3, 'permissions', {permissions}, {permissions: {network: {enabled: true}}, scope: 'turn'});
  await request(4, 'permissions', {permissions}, {permissions: {}, scope: 'turn'});
}
if (prompt === 'research') {
  const cwd = process.cwd();
  const ask = async (id, method, params) => {
    send({id, method, params: {threadId, turnId, itemId: 'tool', ...params}});
    const response = await receive();
    assert.equal(response.id, id);
    return response;
  };
  const command = (id, command, extra = {}) => ask(id, 'item/commandExecution/requestApproval', {kind: 'command', command, cwd, ...extra});
  const accepted = [
    "python3 tools/sources.py find s1 'tỷ lệ'",
    "/bin/bash -lc 'python3 tools/sources.py claims projects/p1'",
    "/bin/bash -lc 'python3 tools/sources.py find s1 '\\''tỷ lệ'\\'''",
    'python3 tools/sources.py add /chat/a.pdf --by creator', "python3 tools/sources.py add 'https://example.org/tim-thay?q=1'",
    "python3 tools/sources.py claim projects/p1 --source s1 --quote 'a' --text 'b'",
    // Exactly as live Codex 0.173.0 sent it.
    '/bin/bash -lc "python3 tools/sources.py find some-id \'hai tu\'"',
  ];
  for (const [i, c] of accepted.entries()) assert.deepEqual((await command('a' + i, c)).result, {decision: 'accept'}, c);
  const declined = [
    'node tools/capture.mjs', "/bin/bash -lc 'node tools/capture.mjs'", 'cat library/sources/s1/text.txt',
    "/bin/bash -lc 'python3 tools/sources.py find '; touch x; echo ''", "/bin/bash -lc 'python3 tools/sources.py list; cat x'",
    'python3 tools/sources.py label projects/p1 hook advice', null,
    "python3 tools/sources.py claim projects/p2 --source s1 --quote 'a' --text 'b'", "/bin/bash -lc 'python3 tools/sources.py claims projects/p2'",
    "python3 tools/sources.py claim projects/p1 --source s1 --quote 'a' --text 'b' --unchecked",
    '/bin/bash -lc "python3 tools/sources.py find s1 \'$(cat x)\'"', '/bin/bash -lc "python3 tools/sources.py find s1 \'`id`\'"',
    '/bin/bash -lc "python3 tools/sources.py find s1 \'a\\"; touch x; \\"\'"', '/bin/sh -lc "python3 tools/sources.py find s1 \'hai tu\'"',
    'python3 tools/sources.py add /chat/b.pdf', "python3 tools/sources.py add 'file:///chat/a.pdf'", 'python3 tools/sources.py add ../../etc/passwd',
  ];
  for (const [i, c] of declined.entries()) assert.deepEqual((await command('d' + i, c)).result, {decision: 'decline'}, String(c));
  assert.deepEqual((await command('cwd', 'python3 tools/sources.py list', {cwd: '/tmp'})).result, {decision: 'decline'});
  assert.deepEqual((await command('stdin', 'python3 tools/sources.py list', {kind: 'writeStdin'})).result, {decision: 'decline'});
  assert.deepEqual((await ask('file', 'item/fileChange/requestApproval', {grantRoot: cwd})).result, {decision: 'decline'});
  const permissions = {network: {enabled: true}, fileSystem: null};
  assert.deepEqual((await ask('perm', 'item/permissions/requestApproval', {permissions})).result, {permissions: {}, scope: 'turn'});
  assert.ok((await ask('input', 'item/tool/requestUserInput', {questions: [{id: 'q', question: 'Tên?', options: null}]})).error);
  message('Đã lưu nguồn');
}
if (prompt === 'progress') {
  notify('turn/plan/updated', {plan: [
    {step: 'Đọc', status: 'completed'}, {step: 'Chạy', status: 'inProgress'}, {step: 'Sửa', status: 'pending'},
  ]});
  const command = {id: 'c', type: 'commandExecution', command: "/bin/bash -lc 'npm test'"};
  notify('item/started', {item: {...command, status: 'inProgress'}});
  notify('item/commandExecution/outputDelta', {itemId: 'c', delta: 'lỗi'});
  notify('item/completed', {item: {...command, status: 'failed', exitCode: 2, aggregatedOutput: 'lỗi 2', durationMs: 16}});
  notify('item/completed', {item: {id: 'f', type: 'fileChange', changes: [{path: 'a.ts', diff: '+1'}], status: 'completed'}});
  notify('item/mcpToolCall/progress', {itemId: 'mcp', message: 'Đang tải'});
  notify('item/completed', {item: {id: 'mcp', type: 'mcpToolCall', server: 'lib', tool: 'read', status: 'completed'}});
  notify('thread/tokenUsage/updated', {tokenUsage: {modelContextWindow: 10000, last: {totalTokens: 40},
    total: {inputTokens: 80, outputTokens: 20, totalTokens: 100, cachedInputTokens: 30}}});
}
if (prompt === 'interrupt') {
  const command = {id: 'c', type: 'commandExecution', command: 'sleep 5'};
  notify('item/started', {item: {...command, status: 'inProgress'}});
  const interrupt = await receive('turn/interrupt');
  assert.deepEqual(interrupt.params, {threadId, turnId});
  reply(interrupt, {});
  notify('item/completed', {item: {...command, status: 'failed', aggregatedOutput: 'Đã hủy'}});
  complete('interrupted');
}
if (prompt === 'limited') {
  notify('error', {error: {message: 'Mất kết nối'}, willRetry: true});
  send({method: 'account/rateLimits/updated', params: {rateLimits: {
    primary: {usedPercent: 31, resetsAt: 10}, secondary: {usedPercent: 100, resetsAt: 25},
  }}});
  const error = {message: 'Hết hạn mức', codexErrorInfo: 'usageLimitExceeded'};
  notify('error', {error, willRetry: false});
  complete('failed', error);
}
if (prompt === 'stale') {
  const ask = (id, isSecret) => send({id, method: 'item/tool/requestUserInput', params: {
    threadId, turnId, itemId: 'q', questions: [{id: 'q', question: 'Tên?', isSecret, options: null}],
  }});
  ask('one', false);
  notify('serverRequest/resolved', {requestId: 'one'});
  message('Hết giờ');
  ask('two', true);
  const response = await receive();
  assert.equal(response.id, 'two');
  assert.ok(response.error);
}
if (prompt === 'patch') {
  const itemId = 'edit';
  notify('item/started', {item: {type: 'fileChange', id: itemId, changes: [], status: 'inProgress'}});
  const changes = [{path: 'storyboard.json', diff: '-A\n+B'}];
  notify('item/fileChange/patchUpdated', {itemId, changes});
  send({id: 8, method: 'item/fileChange/requestApproval', params: {threadId, turnId, itemId}});
  assert.deepEqual(await receive(), {id: 8, result: {decision: 'decline'}});
  notify('item/completed', {item: {type: 'fileChange', id: itemId, changes, status: 'declined'}});
}
complete();
