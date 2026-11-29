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
  for (let f = 0; f < 270; f += 6) {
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

  // Scene 6 (frames 180..209): kit fit (60-word sentence in FitText 600x200)
  const fitFrame = byFrame.get(186)!;
  assert.equal(fitFrame.blocks.length, 1, 'kit fit scene should have 1 block');
  assert.equal(fitFrame.blocks[0].clipped, false, 'FitText 60-word block must not be clipped');
  assert.ok(fitFrame.blocks[0].fontSize >= 28, `FitText fontSize must be >= 28, got ${fitFrame.blocks[0].fontSize}`);

  // Scene 7 (frames 210..239): kit safe (FitText filling <Content>)
  const safeFrame = byFrame.get(216)!;
  assert.equal(safeFrame.blocks.length, 1, 'kit safe scene should have 1 block');
  const sb = safeFrame.blocks[0];
  const safeLeft = 1080 * 0.05;
  const safeRight = 1080 * (1 - 0.14);
  const safeTop = 1920 * 0.1;
  const contentBottom = 1920 * (1 - 0.22 - 0.12);
  assert.ok(sb.x >= safeLeft - 1, `safe x ${sb.x} < ${safeLeft}`);
  assert.ok(sb.y >= safeTop - 1, `safe y ${sb.y} < ${safeTop}`);
  assert.ok(sb.x + sb.w <= safeRight + 1, `safe x+w ${sb.x + sb.w} > ${safeRight}`);
  assert.ok(sb.y + sb.h <= contentBottom + 1, `safe y+h ${sb.y + sb.h} > ${contentBottom}`);

  // Scene 8 (frames 240..269): kit credit (Footage with sourceUrl in mediaMeta)
  const creditFrame = byFrame.get(246)!;
  assert.ok(creditFrame.media.some(m => m.src === '_smoke.jpg'), 'Footage must emit media with src=_smoke.jpg');
  const creditBlk = creditFrame.blocks.find(b => b.role === 'credit');
  assert.ok(creditBlk, 'Footage with sourceUrl must render a credit block');
  assert.equal(creditBlk.creditFor, '_smoke.jpg');
  assert.ok(creditBlk.text.startsWith('Ảnh:'), `credit text should start with Ảnh:, got ${creditBlk.text}`);

  console.log('audit-run.selftest: audit-fixture PASS');
} finally {
  rmSync(measurePath, {force: true});
}

// Second fixture: template "free" with two-line caption on the platform safe bottom
const freeDir = path.join(root, 'studio/fixtures/audit-fixture-free');
const freeMeasurePath = path.join(freeDir, 'audit-measure.json');
try {
  execFileSync('node', [path.join(root, 'app/server/audit-run.ts'), freeDir, '--step', '6'], {
    cwd: root,
    stdio: 'inherit',
  });
  const freeData = JSON.parse(readFileSync(freeMeasurePath, 'utf8')) as AuditMeasure;
  const f = freeData.frames.find(x => x.frame === 18)!;
  assert.ok(f, 'free fixture missing frame 18');
  const cap = f.blocks.find(b => b.role === 'caption');
  assert.ok(cap, 'free fixture caption must carry role="caption"');
  const safeLeft = 1080 * 0.05;
  const safeRight = 1080 * (1 - 0.14);
  const safeBottom = 1920 * (1 - 0.22);
  const bandTop = 1920 * (1 - 0.22 - 0.12);
  assert.ok(cap.x >= safeLeft - 1, `caption x ${cap.x} < safeLeft ${safeLeft}`);
  assert.ok(cap.x + cap.w <= safeRight + 1, `caption x+w ${cap.x + cap.w} > safeRight ${safeRight}`);
  assert.ok(cap.y >= bandTop - 1, `caption y ${cap.y} < bandTop ${bandTop}`);
  assert.ok(cap.y + cap.h <= safeBottom + 1, `caption bottom ${cap.y + cap.h} > safeBottom ${safeBottom}`);
  assert.ok(cap.y + cap.h >= bandTop, `caption bottom ${cap.y + cap.h} < bandTop ${bandTop}`);

  console.log('audit-run.selftest: PASS');
} finally {
  rmSync(freeMeasurePath, {force: true});
}
