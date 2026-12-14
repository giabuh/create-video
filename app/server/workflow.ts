import {execFile} from 'node:child_process';
import path from 'node:path';
import {promisify} from 'node:util';
import type {VideoWorkflow} from '../shared/types.ts';

const tool = path.resolve(import.meta.dirname, '../../tools/workflow.py');
const scenesTool = path.resolve(import.meta.dirname, '../../tools/scenes.py');
const exec = promisify(execFile);

async function run<T>(project: string, command: string, ...args: string[]): Promise<T> {
  try {
    const {stdout} = await exec('python3', [tool, command, project, ...args], {maxBuffer: 8 * 1024 * 1024});
    return JSON.parse(stdout) as T;
  } catch (err) {
    const output = (err as {stdout?: string}).stdout;
    if (output) throw new Error(JSON.parse(output).error);
    throw err;
  }
}

export const workflow = (project: string) => run<VideoWorkflow>(project, 'show');
export const checkExport = (project: string, editor = false) =>
  run<{revision: string}>(project, 'check-export', ...(editor ? ['--editor'] : []));
export const recordExport = (project: string, version: string, revision: string) =>
  run(project, 'exported', version, revision);

/** After a full render: accept the pending scene templates the video uses (tools/scenes.py accept-used); resolves
 *  to the tool's line. `storyboard` is the storyboard as rendered: the live file may have changed during the render.
 *  The export is already final here, so a failure is logged and never thrown. */
export const acceptUsed = (project: string, storyboard: string): Promise<string> =>
  exec('python3', [scenesTool, 'accept-used', project, '--storyboard', storyboard]).then(
    r => r.stdout.trim(),
    (e: Error) => { console.error('accept-used:', e.message); return ''; },
  );
