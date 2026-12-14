import {existsSync} from 'node:fs';
import {readFile, writeFile} from 'node:fs/promises';
import path from 'node:path';
import {renderFrames, selectComposition} from '@remotion/renderer';
import {CHROMIUM_OPTIONS, getServeUrl} from './render.ts';
import {background, draftTabs} from './resources.ts';

const PREFIX = '__AUDIT__';

type AuditFrame = {frame: number; blocks: unknown[]; media: unknown[]};

function fail(msg: string): never {
  console.error(msg);
  process.exit(2);
}

function parseArgs(argv: string[]): {projectDir: string; step: number; review?: string} {
  let projectDir: string | null = null;
  let step = 6;
  let review: string | undefined;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--review-dir') {
      review = argv[++i];
      if (!review) fail('missing --review-dir');
    } else if (a === '--step') {
      const next = argv[++i];
      if (!next || !/^\d+$/.test(next) || Number(next) < 1) fail(`invalid --step: ${next ?? ''}`);
      step = Number(next);
    } else if (a.startsWith('--step=')) {
      const val = a.slice('--step='.length);
      if (!/^\d+$/.test(val) || Number(val) < 1) fail(`invalid --step: ${val}`);
      step = Number(val);
    } else if (a.startsWith('-')) {
      fail(`unknown option: ${a}`);
    } else if (projectDir === null) {
      projectDir = a;
    } else {
      fail(`unexpected argument: ${a}`);
    }
  }
  if (!projectDir) fail('usage: node app/server/audit-run.ts <projectDir> [--step 6]');
  return {projectDir: path.resolve(projectDir), step, review};
}

async function main() {
  background(process.pid);
  const {projectDir, step, review} = parseArgs(process.argv.slice(2));
  const propsPath = path.join(projectDir, 'render-props.json');
  if (!existsSync(propsPath)) fail(`render-props.json missing in ${projectDir}: run tools/prepare.py again`);

  const raw = JSON.parse(await readFile(propsPath, 'utf8')) as Record<string, unknown>;
  const inputProps = {...raw, audit: true};

  const t0 = performance.now();
  const serveUrl = await getServeUrl(path.basename(projectDir)); // projects/<slug> or studio/fixtures/<slug>
  const composition = await selectComposition({
    serveUrl,
    id: 'Reel',
    inputProps,
    chromiumOptions: CHROMIUM_OPTIONS,
  });

  const byFrame = new Map<number, AuditFrame>();
  const picks = new Set<number>(review ? JSON.parse(await readFile(path.join(review, 'picks.json'), 'utf8')) : []);
  const samples = new Set(picks);
  for (let f = 0; f < composition.durationInFrames; f += step) samples.add(f);
  const expected = [...samples].sort((a, b) => a - b);
  await renderFrames({
    concurrency: draftTabs,
    composition,
    serveUrl,
    inputProps,
    outputDir: null,
    ...(review ? {frames: expected, imageFormat: 'jpeg' as const} : {everyNthFrame: step}),
    muted: true,
    chromiumOptions: CHROMIUM_OPTIONS,
    onStart: () => {},
    onFrameUpdate: () => {},
    onFrameBuffer: (buffer, frame) => {
      if (review && picks.has(frame)) return writeFile(path.join(review, frame + '.jpg'), buffer);
    },
    onBrowserLog: (log) => {
      if (log.text.startsWith(PREFIX)) {
        const frame = JSON.parse(log.text.slice(PREFIX.length)) as AuditFrame;
        byFrame.set(frame.frame, frame);
      }
    },
  });

  const missing = expected.filter(f => !byFrame.has(f));
  if (missing.length > 0) {
    fail(`audit probe missing ${missing.length}/${expected.length} sampled frames (first: ${missing.slice(0, 5).join(', ')})`);
  }

  const frames = expected.map(f => byFrame.get(f)!);
  const out = {
    fps: composition.fps,
    width: composition.width,
    height: composition.height,
    step,
    frames,
  };
  await writeFile(path.join(projectDir, 'audit-measure.json'), JSON.stringify(out, null, 2) + '\n');
  const elapsed = ((performance.now() - t0) / 1000).toFixed(2);
  console.log(`${elapsed}s (${frames.length} frames, step ${step})`);
}

main().catch((e: unknown) => {
  const msg = e instanceof Error ? e.message : String(e);
  fail(`audit runner failed: ${msg}`);
});
