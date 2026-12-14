// Word timestamps for one 16 kHz mono wav, printed as one JSON line: [{"w","start","end"}] (seconds).
// Usage: node tools/whisper/words.mjs <in16k.wav> <model> <whisperVersion> <language>
import path from 'node:path';
import {existsSync} from 'node:fs';
import {toCaptions, transcribe} from '@remotion/install-whisper-cpp';
import {background, freeVramMiB} from '../../app/server/resources.ts';

const [input, model, version, language] = process.argv.slice(2);
const dir = path.resolve(import.meta.dirname, '../../.whisper/whisper.cpp');
const cuda = path.resolve(dir, '../cuda');
background(process.pid);

async function gpuReady() {
  if (process.env.REEL_WHISPER_CPU === '1' || !existsSync(path.join(cuda, 'build/bin/whisper-cli'))) return false;
  return await freeVramMiB() >= 2500;
}

const run = whisperPath => transcribe({
  inputPath: path.resolve(input), whisperPath, whisperCppVersion: version, model, modelFolder: dir,
  tokenLevelTimestamps: true, language, printOutput: false, splitOnWord: true,
  additionalArgs: ['--threads', '2', ...(whisperPath === cuda ? ['--no-flash-attn'] : [])],
});
const out = await gpuReady() ? await run(cuda).catch(err => {
  // VRAM may change while another project starts rendering.
  console.error('Whisper CUDA không chạy được, chuyển sang CPU:', err.message.slice(-300));
  return run(dir);
}) : await run(dir);
const {captions} = toCaptions({whisperCppOutput: out});
const words = captions.map((c) => ({w: c.text.trim(), start: c.startMs / 1000, end: c.endMs / 1000})).filter((x) => x.w);
console.log(JSON.stringify(words));
