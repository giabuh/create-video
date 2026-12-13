#!/usr/bin/env node
import assert from 'node:assert/strict';
import readline from 'node:readline';

const args = process.argv.slice(2);
const flag = name => args[args.indexOf(name) + 1];
const send = msg => console.log(JSON.stringify(msg));
const result = {type: 'result', subtype: 'success', total_cost_usd: 0.01, duration_ms: 190};
const lines = readline.createInterface({input: process.stdin})[Symbol.asyncIterator]();
async function read() {
  const {value, done} = await lines.next();
  assert(!done, 'unexpected EOF');
  return JSON.parse(value);
}
assert.equal(flag('--input-format'), 'stream-json');
assert.equal(flag('--output-format'), 'stream-json');
assert.equal(flag('--permission-prompt-tool'), 'stdio');
assert(args.includes('--include-partial-messages') && args.includes('--verbose') && args.includes('-p'));
const first = await read();
assert.equal(first.type, 'user');
assert.equal(first.message.role, 'user');
const session_id = flag(args.includes('--resume') ? '--resume' : '--session-id');
assert.equal(first.session_id, session_id);
send({type: 'system', subtype: 'init', session_id});

const prompt = first.message.content;
if (prompt === 'resumed-with-notification') {
  assert.equal(process.env.CLAUDE_CODE_DISABLE_BACKGROUND_TASKS, '1');
  send({...result,duration_ms:60,usage:{input_tokens:0,output_tokens:0},result:''});
  send({...first,isReplay:true});
  send({type:'assistant',message:{content:[{type:'tool_use',id:'task',name:'Agent',input:{description:'Dựng cảnh',prompt:'private'}}]}});
  send({type:'system',subtype:'task_started',task_id:'sub',tool_use_id:'task'});
  send({type:'assistant',parent_tool_use_id:'task',message:{content:[{type:'text',text:'private'},{type:'tool_use',name:'Read',input:{file_path:'script.json'}}]}});
  send({type:'system',subtype:'task_notification',task_id:'sub',status:'completed',summary:'Đã dựng'});
  send({type:'user',message:{content:[{type:'tool_result',tool_use_id:'task',content:'OK'}]}});
  send({type:'assistant',message:{content:[{type:'text',text:'Đã nhận câu hỏi'}]}});
  send({...result,duration_ms:321});
} else if (prompt.startsWith('echo')) {
  assert(!args.includes('--dangerously-skip-permissions'));
  assert.equal(flag('--permission-mode'), 'manual');
  assert.equal(flag('--resume'), '11111111-1111-4111-8111-111111111111');
  assert.equal(flag('--model'), 'test-model');
  assert.equal(flag('--effort'), 'high');
  assert.equal(flag('--append-system-prompt'), 'ctx');
  assert.equal(process.env.CLAUDE_CONFIG_DIR, '/test-account');
  assert(!process.env.CLAUDECODE);
  send({type: 'stream_event', event: {type: 'content_block_delta', delta: {type: 'text_delta', text: 'echo'}}});
  send({type: 'assistant', message: {content: [{type: 'thinking', thinking: 'hidden'}, {type: 'text', text: prompt}]}});
  send(result);
} else if (prompt === 'permissions') {
  for (const id of ['yes', 'no']) {
    const input = {command: 'ls projects'};
    send({type: 'control_request', request_id: id, request: {subtype: 'can_use_tool', tool_name: 'Bash', input,
      tool_use_id: 't-' + id, permission_suggestions: [{type: 'setMode', mode: 'bypassPermissions'}]}});
    const reply = await read();
    assert.equal(reply.type, 'control_response');
    assert.equal(reply.response.subtype, 'success');
    assert.equal(reply.response.request_id, id);
    if (id === 'yes') assert.deepEqual(reply.response.response, {behavior: 'allow', updatedInput: input});
    else assert.equal(reply.response.response.behavior, 'deny');
  }
  send(result);
} else if (prompt === 'questions') {
  const input = {questions: [
    {question: 'Màu?', header: 'Màu', multiSelect: true, options: [{label: 'Đỏ'}, {label: 'Cam'}]},
    {question: 'Tên?', header: 'Tên', multiSelect: false, options: [{label: 'A'}, {label: 'B'}]},
  ]};
  send({type: 'control_request', request_id: 'ask', request: {subtype: 'can_use_tool', tool_name: 'AskUserQuestion', input}});
  const {response} = await read();
  assert.deepEqual(response.response, {behavior: 'allow', updatedInput: {...input, answers: {'Màu?': 'Đỏ, Cam', 'Tên?': 'Khác'}}});
  send(result);
} else if (prompt === 'read' || prompt === 'full') {
  if (prompt === 'full') {
    assert.equal(flag('--permission-mode'), 'bypassPermissions');
  } else {
    assert(args.includes('--restricted') && args.includes('--strict-mcp-config'));
    assert(!flag('--tools').split(',').some(name => ['Bash', 'Write', 'Edit', 'Agent', 'Skill'].includes(name)));
    assert(flag('--tools').includes('Read') && flag('--tools').includes('AskUserQuestion'));
    send({type: 'control_request', request_id: 'write', request: {subtype: 'can_use_tool', tool_name: 'Edit', input: {file_path: 'a'}}});
    assert.equal((await read()).response.response.behavior, 'deny');
  }
  send(result);
} else if (prompt === 'follow' || prompt === 'lost') {
  assert(args.includes('--replay-user-messages'));
  const next = await read();
  assert.equal(next.type, 'user');
  assert.notEqual(first.uuid, next.uuid);
  assert(next.uuid && next.message.content.includes('/images/2.png'));
  send({...first, isReplay: true});
  if (prompt === 'follow') send({...next, isReplay: true});
  send(result);
} else if (prompt === 'tools') {
  const assistant = content => send({type: 'assistant', message: {content}});
  assistant([{type: 'tool_use', id: 'todo', name: 'TodoWrite', input: {todos: [
    {content: 'Đọc', status: 'completed'}, {content: 'Đổi', status: 'in_progress'}, {content: 'Xem', status: 'pending'},
  ]}}, {type: 'tool_use', id: 'b', name: 'Bash', input: {command: 'npm test'}}]);
  send({type: 'tool_progress', tool_use_id: 'b', tool_name: 'Bash', elapsed_time_seconds: 3});
  send({type: 'system', subtype: 'task_progress', tool_use_id: 'b', description: 'Đang kiểm tra'});
  send({type: 'assistant', parent_tool_use_id: 'b', message: {content: [{type: 'text', text: 'hidden'}]}});
  send({type: 'user', message: {role: 'user', content: [
    {type: 'tool_result', tool_use_id: 'b', is_error: true, content: [{type: 'text', text: 'failed'}, {type: 'thinking', thinking: 'hidden'}]},
    {type: 'tool_result', tool_use_id: 'todo', content: 'updated'},
  ]}});
  send(result);
} else if (prompt === 'usage') {
  send({type: 'assistant', message: {model: 'model-a', content: [], usage: {
    input_tokens: 10, output_tokens: 4, cache_creation_input_tokens: 2, cache_read_input_tokens: 15,
  }}});
  send({...result, usage: {input_tokens: 30, output_tokens: 14, cache_read_input_tokens: 25},
    modelUsage: {'model-a': {contextWindow: 200000}}});
  send(result);
} else if (prompt === 'interrupt') {
  const interrupt = await read();
  assert.equal(interrupt.type, 'control_request');
  assert.equal(interrupt.request.subtype, 'interrupt');
  assert(interrupt.request_id);
  send({type: 'control_response', response: {subtype: 'success', request_id: interrupt.request_id}});
  send(result);
} else if (prompt === 'limit' || prompt === 'crash') {
  send({type: 'rate_limit_event', rate_limit_info: {status: 'rejected', resetsAt: 1795514400, utilization: 1}});
  if (prompt === 'limit') send({...result, is_error: true, api_error_status: 429, result: 'Hết lượt'});
  else {
    console.error('first line\nfailed');
    process.exit(3);
  }
} else if (prompt === 'cancel') {
  send({type: 'control_request', request_id: 'old', request: {subtype: 'can_use_tool', tool_name: 'Edit', input: {file_path: 'a'}}});
  send({type: 'control_cancel_request', request_id: 'old'});
  send({type: 'control_request', request_id: 'unsupported', request: {subtype: 'unknown'}});
  send({type: 'assistant', message: {content: [{type: 'text', text: 'cancelled'}]}});
  const {response} = await read();
  assert.equal(response.request_id, 'unsupported');
  assert.equal(response.subtype, 'error');
  send(result);
} else if (prompt === 'between') {
  const next = await read();
  send(result);
  send({...next, isReplay: true});
  send({type: 'assistant', message: {content: [{type: 'text', text: 'Đã nhận'}]}});
  send({...result, duration_ms: 321});
} else if (prompt === 'eof') {
  process.stdout.end();
  await lines.next();
} else if (prompt === 'tasks') {
  const tool = (id, name, input) => send({type: 'assistant', message: {content: [{type: 'tool_use', id, name, input}]}});
  const reply = (id, content, is_error = false) => send({type: 'user', message: {content: [{type: 'tool_result', tool_use_id: id, content, is_error}]}});
  tool('a', 'TaskCreate', {subject: 'Dựng cảnh'});
  reply('a', 'Task #7 created successfully: Dựng cảnh');
  tool('b', 'TaskUpdate', {taskId: '7', status: 'in_progress'});
  reply('b', 'Updated task #7 status');
  tool('c', 'TaskUpdate', {taskId: '7', status: 'completed'});
  reply('c', 'failed', true);
  send(result);
} else {
  throw new Error(prompt);
}
