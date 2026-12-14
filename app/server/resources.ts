import {execFile} from 'node:child_process';
import {existsSync} from 'node:fs';
import {availableParallelism, getPriority, setPriority} from 'node:os';
import {promisify} from 'node:util';

// Linux children inherit their parent's nice level. Leave the UI and API at normal priority.
export function background(pid: number | undefined): void {
  if (!pid || process.platform !== 'linux') return;
  try {
    if (getPriority(pid) < 8) setPriority(pid, 8);
  } catch { /* A short-lived child can exit between spawn and setPriority. */ }
}

export const draftTabs = Math.min(2, availableParallelism());
export const hasNvidia = existsSync('/dev/nvidiactl');
export const exportChunks = 3;
export const tabsPerChunk = 2;

// Three browsers use ~2.6 GiB. Keep room for the desktop and the resident TTS model.
export function canSplit(frames: number, freeMiB: number, cores: number): boolean {
  return frames >= 300 && freeMiB >= 3000 && cores >= exportChunks * tabsPerChunk;
}

const run = promisify(execFile);
export async function freeVramMiB(): Promise<number> {
  return run('nvidia-smi', ['--query-gpu=memory.free', '--format=csv,noheader,nounits'], {timeout: 3000})
    .then(r => Number.parseInt(r.stdout, 10), () => 0);
}

export async function splitExport(frames: number): Promise<boolean> {
  if (!hasNvidia || frames < 300) return false;
  return canSplit(frames, await freeVramMiB(), availableParallelism());
}
