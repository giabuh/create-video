import {mkdir, readFile, writeFile} from 'node:fs/promises';
import path from 'node:path';
import {expect, test, vi} from 'vitest';
import {makeTestRoot} from './testRoot.ts';
import {acceptUsed} from './workflow.ts';

const meta = {
  id: 'Alpha', title: 'Câu mở', ideaTypes: ['opening'], useWhen: 'x', avoidWhen: 'y', needs: ['none'], formats: ['doc'], seconds: [3, 7],
  layouts: [{id: 'low', title: 'Thấp'}], example: {layout: 'low'},
};

const board = (...ids: string[]) => JSON.stringify({scenes: [{id: 's1', duration: 2, motion: ids.map(id => ({component: `scene/${id}`}))}]});

test('acceptUsed accepts the pending scene templates of the rendered storyboard, in the project\'s own repo', async () => {
  const root = await makeTestRoot();
  const project = path.join(root, 'projects/p1'), live = path.join(project, 'storyboard.json'), snapshot = path.join(project, 'reel-v1.storyboard.json');
  expect(await acceptUsed(project, live)).toContain('Không có'); // no scene template in use, no studio/ folder needed
  for (const id of ['Alpha', 'Beta']) {
    await mkdir(path.join(root, 'studio/src/scenes', id), {recursive: true});
    await writeFile(path.join(root, 'studio/src/scenes', id, 'meta.json'), JSON.stringify({...meta, id}));
    await writeFile(path.join(root, 'studio/src/scenes', id, 'index.tsx'), 'export default {};\n');
  }
  await writeFile(snapshot, board('Alpha'));
  await writeFile(live, board('Alpha', 'Beta')); // Beta was added while the render ran
  expect(await acceptUsed(project, snapshot)).toContain('Alpha');
  const state = JSON.parse(await readFile(path.join(root, 'scene-library.json'), 'utf8'));
  expect(state.templates.Alpha).toMatchObject({status: 'accepted', origin: 'seed'});
  expect(state.templates.Beta).toBeUndefined();
});

test('acceptUsed never fails an export that is already final', async () => {
  const root = await makeTestRoot();
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  expect(await acceptUsed(path.join(root, 'projects/ghost'), path.join(root, 'projects/ghost/storyboard.json'))).toBe('');
  expect(await acceptUsed(path.join(root, 'projects/p1'), path.join(root, 'projects/p1/reel-v9.storyboard.json'))).toBe('');
  expect(log).toHaveBeenCalled();
  log.mockRestore();
});
