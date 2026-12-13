import {mkdtemp, mkdir, rm, symlink, writeFile} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {it, expect, vi} from 'vitest';
import {repoRoot} from '../paths.ts';
import {agentLog} from './agents.ts';

it('reads only public tool summaries from this session and recognizes stopped workers on resume', async () => {
  const home = await mkdtemp(path.join(os.tmpdir(), 'agent-test-'));
  const sessionId = '11111111-1111-4111-8111-111111111111';
  const folder = path.join(home, '.claude', 'projects', repoRoot().replace(/[^a-zA-Z0-9]/g, '-'), sessionId);
  const tasks = path.join(folder, 'subagents');
  vi.stubEnv('REEL_CLAUDE_HOME', home);
  try {
    await mkdir(tasks, {recursive: true});
    await writeFile(path.join(tasks, 'agent-one.meta.json'), JSON.stringify({toolUseId: 'call', agentType: 'editor'}));
    await writeFile(
      path.join(tasks, 'agent-one.jsonl'),
      [
        {
          sessionId,
          type: 'assistant',
          message: {
            content: [
              {type: 'thinking', text: 'private'},
              {type: 'tool_use', name: 'Bash', id: '1', input: {command: 'SECRET=private cat script.json'}},
            ],
          },
        },
        {sessionId, type: 'user', message: {content: [{type: 'tool_result', tool_use_id: '1', content: 'private'}]}},
        {sessionId: 'other', type: 'assistant', message: {content: [{type: 'tool_use', id: '2', name: 'private'}]}},
      ]
        .map((v) => JSON.stringify(v))
        .join('\n'),
    );
    await writeFile(
      folder + '.jsonl',
      JSON.stringify({
        type: 'user',
        sessionId,
        message: {content: '<task-notification>\n<task-id>one</task-id>\n<status>stopped</status>'},
      }),
    );
    const data = await agentLog(sessionId, 'call');
    expect(data).toMatchObject({role: 'editor', outcome: 'stopped', actions: [{name: 'Bash · script.json', state: 'done'}]});
    expect(JSON.stringify(data)).not.toContain('private');
    expect(await agentLog(sessionId, 'other')).toBeNull();
    await symlink(path.join(tasks, 'agent-one.meta.json'), path.join(tasks, 'agent-link.meta.json'));
    await rm(path.join(tasks, 'agent-one.meta.json'));
    expect(await agentLog(sessionId, 'call')).toBeNull();
  } finally {
    vi.unstubAllEnvs();
    await rm(home, {recursive: true, force: true});
  }
});
