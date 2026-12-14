#!/usr/bin/env node
// Test double for `codex exec --json`. Behaviour is picked by words in the prompt: LIMIT, NOTHREAD.
import {createInterface} from 'node:readline';
import {randomUUID} from 'node:crypto';

const args = process.argv.slice(2);
const out = o => process.stdout.write(JSON.stringify(o) + '\n');
let prompt = '';
process.stdin.setEncoding('utf8');
if (args[0] === 'app-server') {
  let threadId, mode, model, dev, access;
  const turnId = 'turn';
  const notify = (method, params) => out({method, params: {threadId, turnId, ...params}});
  createInterface({input: process.stdin}).on('line', line => {
    const {id, method, params: p} = JSON.parse(line);
    const reply = result => out({id, result});
    if (method === 'initialize') reply({});
    if (method === 'config/read') reply({config: {}});
    if (method === 'account/rateLimits/read') {
      const now = Math.floor(Date.now()/1000);
      reply({rateLimits:{limitId:'codex',primary:{usedPercent:14,windowDurationMins:300,resetsAt:now+3600},
        secondary:{usedPercent:41,windowDurationMins:10080,resetsAt:now+172800}}});
    }
    if (method === 'thread/start' || method === 'thread/resume') {
      threadId = p.threadId ?? randomUUID();
      mode = p.threadId ? 'resume' : 'new';
      model = p.model;
      const profile = p.config?.default_permissions;
      access = (profile ? 'read-only' : p.sandbox) + ' ' + p.approvalPolicy;
      dev = p.developerInstructions ? 'yes' : 'no';
      const sandbox = {'read-only': {type: 'readOnly', networkAccess: false}, 'workspace-write': {type: 'workspaceWrite'}}[profile ? 'read-only' : p.sandbox] ?? {type: 'dangerFullAccess'};
      reply({thread: {id: threadId}, sandbox, ...(profile && {activePermissionProfile: {id: profile, extends: null}})});
    }
    if (method === 'turn/steer') reply({turnId});
    if (method === 'turn/interrupt') notify('turn/completed', {turn: {id: turnId, status: 'interrupted'}});
    if (method === 'turn/start') {
      reply({turn: {id: turnId}});
      const input = p.input[0].text;
      if (input === 'CHECK_ACCESS') {
        notify('item/completed',{item:{type:'subAgentActivity',id:'spawn',kind:'started',agentThreadId:'child',agentPath:'/root/editor'}});
        notify('item/completed',{item:{type:'collabAgentToolCall',id:'wait',tool:'wait',receiverThreadIds:['child'],agentsStates:{child:{status:'completed',message:'Đã xem cảnh mở đầu'}}}});
      }
      const item = {
        type: 'commandExecution',
        id: 'shell',
        command: 'ls projects',
        status: 'completed',
        exitCode: 0,
        aggregatedOutput: '_smoke',
      };
      notify('item/completed', {item});
      if (input === 'SLOW') return;
      if (input.startsWith('STUDIO_RESEARCH_JSON ')) {
        const research = JSON.parse(input.slice('STUDIO_RESEARCH_JSON '.length));
        notify('item/completed', {item: {id: 'msg', type: 'agentMessage', text: 'Tôi sẽ đọc nguồn.\n```studio\n' + JSON.stringify({research}) + '\n```'}});
        notify('turn/completed', {turn: {id: turnId, status: 'completed'}});
        return;
      }
      if (access === 'read-only on-request') {
        notify('item/completed', {item: {id: 'msg', type: 'agentMessage', text: 'RESEARCH_REPLY mode=' + mode + ' thread=' + threadId}});
        notify('turn/completed', {turn: {id: turnId, status: 'completed'}});
        return;
      }
      const text =
        'engine=codex mode=' +
        mode +
        ' thread=' +
        threadId +
        ' dev=' +
        dev +
        (model ? ' -m=' + model : '') +
        (p.effort ? ' -c=' + JSON.stringify(p.effort) : '') +
        ' prompt=' +
        (input === 'CHECK_ACCESS' ? access : input);
      notify('item/completed', {item: {id: 'msg', type: 'agentMessage', text}});
      notify('turn/completed', {turn: {id: turnId, status: 'completed'}});
    }
  });
} else {
  process.stdin.on('data', d => {
    prompt += d;
  });
  process.stdin.on('end', () => {
    run();
  });
}

function run() {
  const resume = args[0] === 'exec' && args[1] === 'resume';
  const thread = resume ? args[args.length - 2] : randomUUID();
  if (resume && prompt.includes('NOTHREAD')) {
    process.stderr.write(`Error: thread/resume: thread/resume failed: no rollout found for thread id ${thread} (code -32600)\n`);
    process.exit(1);
  }
  out({type: 'thread.started', thread_id: thread});
  out({type: 'turn.started'});
  if (prompt.includes('LIMIT')) {
    out({type: 'error', message: "You've hit your usage limit."});
    out({type: 'turn.failed', error: {message: "You've hit your usage limit."}});
    process.exit(1);
  }
  const pick = (f, pre) => {
    const i = args.findIndex((a, j) => args[j - 1] === f && a.startsWith(pre));
    return i < 0 ? '' : ` ${f}=${args[i].slice(pre.length)}`;
  };
  const c = args.indexOf('-c');
  const dev = c >= 0 && args[c + 1].startsWith('developer_instructions=') ? 'yes' : 'no';
  const reply = `engine=codex mode=${resume ? 'resume' : 'new'} thread=${thread} dev=${dev}${pick('-m', '')}${pick('-c', 'model_reasoning_effort=')} prompt=${prompt.trim()}`;
  const cmd = "/bin/bash -lc 'ls projects'";
  out({
    type: 'item.started',
    item: {id: 'item_0', type: 'command_execution', command: cmd, aggregated_output: '', exit_code: null, status: 'in_progress'},
  });
  out({
    type: 'item.completed',
    item: {id: 'item_0', type: 'command_execution', command: cmd, aggregated_output: '_smoke\n', exit_code: 0, status: 'completed'},
  });
  out({type: 'item.completed', item: {id: 'item_1', type: 'agent_message', text: reply}});
  out({type: 'turn.completed', usage: {input_tokens: 10, cached_input_tokens: 0, output_tokens: 5}});
}
