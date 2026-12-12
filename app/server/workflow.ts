import {execFile} from 'node:child_process';
import path from 'node:path';
import {promisify} from 'node:util';
import type {VideoWorkflow} from '../shared/types.ts';

const tool = path.resolve(import.meta.dirname, '../../tools/workflow.py');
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
