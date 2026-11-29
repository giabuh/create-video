import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync, rmSync} from 'node:fs';
import path from 'node:path';
import {repoRoot} from './paths.ts';

type AuditBlock = {
  text: string;
  x: number;
  y: number;
  w: number;
  h: number;
  fontSize: number;
  opacity: number;
  clipped: boolean;
  role?: 'caption' | 'cta' | 'logo' | 'decorative' | 'credit';
  creditFor?: string;
};
type AuditMedia = {src: string | null; x: number; y: number; w: number; h: number; opacity: number};
type AuditFrame = {frame: number; blocks: AuditBlock[]; media: AuditMedia[]};
type AuditMeasure = {fps: number; width: number; height: number; step: number; frames: AuditFrame[]};

const root = repoRoot();
const fixtureDir = path.join(root, 'studio/fixtures/audit-fixture');
const measurePath = path.join(fixtureDir, 'audit-measure.json');

try {
  execFileSync('node', [path.join(root, 'app/server/audit-run.ts'), fixtureDir, '--step', '6'], {
    cwd: root,
    stdio: 'inherit',
  });
  const data = JSON.parse(readFileSync(measurePath, 'utf8')) as AuditMeasure;
  assert.equal(data.fps, 30);
  assert.equal(data.width, 1080);
  assert.equal(data.height, 1920);
  assert.equal(data.step, 6);

  const byFrame = new Map<number, AuditFrame>(data.frames.map(f => [f.frame, f]));
  for (let f = 0; f < 180; f += 6) {
    assert.ok(byFrame.has(f), `missing sampled frame ${f}`);
  }

  // Scene 0 (frames 0..29): overflow
  const overflowFrame = byFrame.get(6)!;
  assert.ok(overflowFrame.blocks.length >= 1, 'overflow scene should have a block');
  assert.equal(overflowFrame.blocks[0].clipped, true, 'overflow block must be clipped');

  // Scene 1 (frames 30..59): words
  const wordsFrame = byFrame.get(36)!;
  assert.equal(wordsFrame.blocks.length, 1, `words scene must yield 1 block, got ${wordsFrame.blocks.length}`);
  assert.equal(wordsFrame.blocks[0].text, 'Mỗi từ một nhịp bật lên');
  assert.equal(wordsFrame.blocks[0].clipped, false, 'words block must not be clipped');

  // Scene 2 (frames 60..89): faded
  const fadedFrame = byFrame.get(66)!;
  assert.equal(fadedFrame.blocks.length, 1);
  assert.ok(fadedFrame.blocks[0].opacity < 0.6, `faded opacity must be < 0.6, got ${fadedFrame.blocks[0].opacity}`);

  // Scene 3 (frames 90..119): small
  const smallFrame = byFrame.get(96)!;
  assert.equal(smallFrame.blocks.length, 1);
  assert.ok(
    smallFrame.blocks[0].fontSize >= 19 && smallFrame.blocks[0].fontSize <= 21,
    `small fontSize must be in [19, 21], got ${smallFrame.blocks[0].fontSize}`,
  );

  // Scene 4 (frames 120..149): roles
  const rolesFrame = byFrame.get(126)!;
  const byRole = new Map(rolesFrame.blocks.map(b => [b.role, b]));
  for (const r of ['caption', 'cta', 'logo', 'decorative', 'credit'] as const) {
    assert.ok(byRole.has(r), `roles scene missing role=${r}`);
  }
  assert.equal(byRole.get('credit')!.creditFor, 'a.jpg');

  // Scene 5 (frames 150..179): edge
  const edgeFrame = byFrame.get(156)!;
  assert.equal(edgeFrame.blocks.length, 1);
  const rightEdge = edgeFrame.blocks[0].x + edgeFrame.blocks[0].w;
  assert.ok(rightEdge >= 1068 && rightEdge <= 1072, `edge x+w must be in [1068, 1072], got ${rightEdge}`);

  console.log('audit-run.selftest: PASS');
} finally {
  rmSync(measurePath, {force: true});
}
