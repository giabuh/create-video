import {mkdir, readFile, writeFile} from 'node:fs/promises';
import path from 'node:path';
import {expect, test, vi} from 'vitest';
import {makeTestRoot} from './testRoot.ts';
import {acceptUsed} from './workflow.ts';

const meta = {
  id: 'Alpha', title: 'Câu mở', ideaTypes: ['opening'], useWhen: 'x', avoidWhen: 'y', needs: ['none'], formats: ['doc'], seconds: [3, 7],
  layouts: [{id: 'low', title: 'Thấp'}], example: {layout: 'low'},
};

test('acceptUsed accepts the pending scene templates of the project, in the project\'s own repo', async () => {
  const root = await makeTestRoot();
  const project = path.join(root, 'projects/p1');
  expect(await acceptUsed(project)).toContain('Không có'); // no scene template in use, no studio/ folder needed
  await mkdir(path.join(root, 'studio/src/scenes/Alpha'), {recursive: true});
  await writeFile(path.join(root, 'studio/src/scenes/Alpha/meta.json'), JSON.stringify(meta));
  await writeFile(path.join(root, 'studio/src/scenes/Alpha/index.tsx'), 'export default {};\n');
  await writeFile(path.join(project, 'storyboard.json'), JSON.stringify({scenes: [{id: 's1', duration: 2, motion: [{component: 'scene/Alpha'}]}]}));
  expect(await acceptUsed(project)).toContain('Alpha');
  const state = JSON.parse(await readFile(path.join(root, 'scene-library.json'), 'utf8'));
  expect(state.templates.Alpha).toMatchObject({status: 'accepted', origin: 'seed'});
});

test('acceptUsed never fails an export that is already final', async () => {
  const root = await makeTestRoot();
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  expect(await acceptUsed(path.join(root, 'projects/ghost'))).toBe('');
  expect(log).toHaveBeenCalled();
  log.mockRestore();
});
