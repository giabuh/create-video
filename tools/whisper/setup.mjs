// One-time: build whisper.cpp and download the model into .whisper/ (git-ignored), via Remotion's installer.
// Usage: node tools/whisper/setup.mjs [--cuda]   (reads config.json "align": {version, model})
import {execFileSync} from 'node:child_process';
import {existsSync, readFileSync} from 'node:fs';
import path from 'node:path';
import {downloadWhisperModel, installWhisperCpp} from '@remotion/install-whisper-cpp';
import {background} from '../../app/server/resources.ts';

const root = path.resolve(import.meta.dirname, '../..');
const a = JSON.parse(readFileSync(path.join(root, 'config.json'), 'utf8')).align ?? {};
const version = a.version ?? '1.9.5', model = a.model ?? 'large-v3-turbo';
const dir = path.join(root, '.whisper', 'whisper.cpp');
background(process.pid);
console.log(`whisper.cpp ${version} -> ${dir}`);
await installWhisperCpp({version, to: dir, printOutput: true});
if (process.argv.includes('--cuda')) {
  // Keep the stock executable available on machines with no GPU or too little free VRAM.
  const build = path.resolve(dir, '../cuda/build');
  const local = path.resolve(dir, '../toolkit/usr/local/cuda-13.3');
  const toolkit = process.env.CUDAToolkit_ROOT ?? (existsSync(path.join(local, 'bin/nvcc')) ? local : undefined);
  const opts = {stdio: 'inherit', env: {...process.env}};
  if (toolkit) opts.env.PATH = path.join(toolkit, 'bin') + path.delimiter + process.env.PATH;
  execFileSync('cmake', ['-S', dir, '-B', build, '-DGGML_CUDA=ON', '-DCMAKE_BUILD_TYPE=Release',
    '-DWHISPER_BUILD_TESTS=OFF', '-DGGML_CUDA_NCCL=OFF', '-DGGML_CUDA_GRAPHS=OFF',
    '-DGGML_CUDA_FA=OFF', '-DCMAKE_CUDA_ARCHITECTURES=native',
    ...(toolkit ? [`-DCUDAToolkit_ROOT=${toolkit}`] : [])], opts);
  execFileSync('cmake', ['--build', build, '--target', 'whisper-cli', '--parallel', '3'], opts);
}
console.log(`model ${model}`);
await downloadWhisperModel({model, folder: dir, printOutput: true});
console.log('whisper ready');
