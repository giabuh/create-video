#!/usr/bin/env node
// CLI render with the same audio peak limiter as the app: node tools/render.mjs projects/<slug>
import {execFileSync} from 'node:child_process';
import {copyFileSync, existsSync, readdirSync, readFileSync, renameSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {acceptUsed, checkExport, recordExport} from '../app/server/workflow.ts';
import {limiterArgs} from '../app/server/limiter.ts';
import {background, exportChunks, splitExport, tabsPerChunk} from '../app/server/resources.ts';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const arg = process.argv[2];
const dir = arg && path.resolve(root, arg);
if (!dir || !existsSync(path.join(dir, 'render-props.json'))) {
  console.error('Dùng: make render P=projects/<slug>  (cần chạy prepare trước để có render-props.json)');
  process.exit(1);
}
const max = Math.max(0, ...readdirSync(dir).flatMap(f => { const m = /^reel-v(\d+)\./.exec(f); return m ? [Number(m[1])] : []; }));
const name = `reel-v${max + 1}`;
const tmp = path.join(dir, `${name}.tmp.mp4`), lim = path.join(dir, `${name}.lim.mp4`);
const board = path.join(tmpdir(), `reel-storyboard-${process.pid}.json`); // the storyboard as rendered, for accept-used
try {
  const {revision} = await checkExport(dir);
  copyFileSync(path.join(dir, 'storyboard.json'), board); // what this render shows: the live file may change meanwhile
  background(process.pid);
  const props = path.join(dir, 'render-props.json');
  const {totalSeconds, fps} = JSON.parse(readFileSync(props, 'utf8'));
  const tabs = await splitExport(Math.ceil(totalSeconds * fps)) ? [`--concurrency=${exportChunks * tabsPerChunk}`] : [];
  execFileSync('npx', ['remotion', 'render', 'Reel', tmp, `--props=${props}`, ...tabs], {cwd: path.join(root, 'studio'), stdio: 'inherit'});
  execFileSync('ffmpeg', limiterArgs(tmp, lim), {stdio: 'inherit'});
  renameSync(lim, tmp);
  renameSync(tmp, path.join(dir, `${name}.mp4`));
  await recordExport(dir, name, revision);
  console.log(`-> ${path.join(arg, name)}.mp4`);
  const accepted = await acceptUsed(dir, board);
  rmSync(board, {force: true});
  if (accepted) console.log(accepted);
} catch (e) {
  rmSync(tmp, {force: true}); rmSync(lim, {force: true}); rmSync(board, {force: true});
  console.error('Render lỗi:', e.message);
  process.exit(1);
}
