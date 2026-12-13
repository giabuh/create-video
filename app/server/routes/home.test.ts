import {mkdir, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {expect, it} from 'vitest';
import {makeTestRoot} from '../testRoot.ts';
import {setup} from './testApp.ts';

it('summarizes unresolved project choices without returning scripts, notes or media', async () => {
  const dir = join(await makeTestRoot(), 'projects/p1');
  const {req} = setup();
  await writeFile(join(dir, 'script.json'), JSON.stringify({version: 1, status: 'directions', directions: [{hook: 'private'}]}));
  await writeFile(join(dir, 'workspace.json'), JSON.stringify({
    decisions: [{title: 'Chọn giọng đọc'}], proposals: [{original: 'private'}],
    notes: [{text: 'private'}, {text: 'private', sent: {chatId: 'c'}}],
  }));
  const result = await (await req('/api/home')).json();
  expect(result).toEqual([{slug: 'p1', status: 'directions', mtime: expect.any(Number),
    pending: ['Chọn hướng kể chuyện', 'Chọn giọng đọc', '1 góp ý chưa gửi', '1 đề xuất chỉnh sửa']}]);
});

it('only requests frame review when the file exists and has not been approved for this script', async () => {
  const dir = join(await makeTestRoot(), 'projects/p1');
  const {req} = setup();
  const pending = async () => (await (await req('/api/home')).json())[0].pending;
  await writeFile(join(dir, 'script.json'), JSON.stringify({version: 1, status: 'approved', approved: {hash: 'new'}}));
  await writeFile(join(dir, 'workspace.json'), JSON.stringify({reviewFrames: true, framesApproved: 'old'}));
  expect(await pending()).toEqual([]);
  await mkdir(join(dir, 'preview'));
  await writeFile(join(dir, 'preview/style.png'), 'sample');
  expect(await pending()).toEqual(['Duyệt khung hình mẫu']);
  await writeFile(join(dir, 'workspace.json'), JSON.stringify({reviewFrames: true, framesApproved: 'new'}));
  expect(await pending()).toEqual([]);
});

it('handles a missing script in an older project and surfaces damaged files separately', async () => {
  const dir = join(await makeTestRoot(), 'projects/p1');
  const {req} = setup();
  expect(await (await req('/api/home')).json()).toEqual([{slug: 'p1', status: null, mtime: 0, pending: []}]);
  await writeFile(join(dir, 'script.json'), '{');
  await writeFile(join(dir, 'workspace.json'), '{');
  expect(await (await req('/api/home')).json()).toMatchObject([{pending: ['Kiểm tra tệp kịch bản', 'Kiểm tra dữ liệu dự án']}]);
});
