import {mkdir, writeFile} from 'node:fs/promises';
import path from 'node:path';
import {expect, it} from 'vitest';
import {approveScript, writeScript, WRITING_STAGE} from '../../e2e/scriptFixture.ts';
import {makeTestRoot} from '../testRoot.ts';
import {videoWorkflow} from './videoWorkflow.ts';

it('routes approved requests to the matching project skill on both providers', async () => {
  const root = await makeTestRoot();
  approveScript(root, 'p1');
  for (const [engine, dir] of [
    ['codex', '.agents'],
    ['claude', '.claude'],
  ] as const) {
    const route = (text: string) => videoWorkflow('p1', engine, text, 'workspace');
    const approval = await route('Tôi duyệt kịch bản.');
    expect(approval).toContain('make draft P=projects/p1');
    expect(approval).toContain('tools/workflow.py show projects/p1');
    expect(approval).toContain(`--by ${engine}`);
    expect(approval).toContain(dir + '/skills/remotion-markup/SKILL.md');
    expect(await route('[cảnh c3 · 0:11.0 · khung 330] Chỉnh phụ đề')).toContain(dir + '/skills/remotion-captions/SKILL.md');
    expect(await route('thêm bản đồ')).toContain('remotion-maps');
    expect(await route('Xuất video')).toContain('remotion-render');
    expect(await route('/make-reel sửa phụ đề')).not.toContain('remotion-');
    expect(await videoWorkflow('p1', engine, 'Tạo video', 'read')).toBe('');
  }
  writeScript(root, 'p1', {...WRITING_STAGE, status: 'approved', approved: {hash: 'stale'}});
  expect(await videoWorkflow('p1', 'codex', 'Tôi duyệt kịch bản.', 'workspace')).not.toContain('make draft');
});

it('keeps the script gate for new projects and recognizes legacy voiced projects', async () => {
  const root = await makeTestRoot();
  const audio = path.join(root, 'projects/p1/audio');
  await mkdir(audio);
  const route = () => videoWorkflow('p1', 'claude', 'Sửa chuyển cảnh', 'workspace');
  expect(await route()).not.toContain('make draft');
  await writeFile(path.join(audio, 's1.wav'), 'fixture');
  expect(await route()).toContain('remotion-markup');
});
