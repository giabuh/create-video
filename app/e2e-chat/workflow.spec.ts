import {execFileSync} from 'node:child_process';
import {rmSync, writeFileSync} from 'node:fs';
import path from 'node:path';
import {expect, test} from '@playwright/test';
import {submitScript, writeScript, WRITING_STAGE} from '../e2e/scriptFixture.ts';

const root = path.resolve(import.meta.dirname, '../..');
const slug = 'e2e-flow-' + Date.now();
const project = path.join(root, 'projects', slug);
test.afterAll(() => rmSync(project, {recursive: true, force: true}));

test('project workflow stays with the composer through terminal edits, reload and approval', async ({page}) => {
  const result = await page.request.post('/api/projects', {data: {name: slug}});
  expect(result.ok()).toBe(true);
  writeScript(root, slug, {...WRITING_STAGE, framework: 'proof-first'});
  submitScript(root, slug);
  await page.goto('/p/' + slug);
  const panel = page.getByRole('region', {name: 'Quy trình dựng video'});
  const heading = panel.getByRole('button', {name: /Kịch bản.*Chờ bạn duyệt/});
  await expect(heading).toBeVisible();
  const input = page.getByLabel(/Tin nhắn cho/);
  await input.fill('Để dành góp ý này');
  const y = (await input.boundingBox())!.y;
  await heading.click();
  await expect(panel.getByText('Dựng cảnh', {exact: true})).toBeVisible();
  await heading.click();
  await expect(panel.getByText('Dựng cảnh', {exact: true})).toBeHidden();
  expect((await input.boundingBox())!.y).toBeCloseTo(y, 0);
  await panel.getByRole('button', {name: '1 cảnh báo'}).click();
  await expect(panel.getByRole('button', {name: 'Câu 2'})).toBeVisible();
  await panel.getByRole('button', {name: 'Câu 5'}).click();
  await expect(page.locator('li[data-selected=true]')).toContainText(WRITING_STAGE.beats[4].text);
  const task = (...args: string[]) => execFileSync('python3', [path.join(root, 'tools/workflow.py'), 'task', project, 'hook', '2', ...args]);
  task('doing', '--by', 'codex', '--title', 'Kiểm tra mở đầu', '--why', 'Giúp người xem nhận ra vấn đề.');
  await panel.getByRole('button', {name: /Xem 4 việc/}).click();
  await expect(panel.locator('b').filter({hasText: 'Kiểm tra mở đầu'})).toBeVisible();
  task('done', '--by', 'claude', '--note', 'Đã kiểm tra lời đọc', '--beat', 'pain');
  await expect(panel.getByText('Giúp người xem nhận ra vấn đề.')).toBeVisible();
  await expect(panel.getByText('Đã kiểm tra lời đọc')).toBeVisible();
  await panel.getByRole('button', {name: 'Câu 2'}).click();
  await expect(page.locator('li[data-selected=true]')).toContainText(WRITING_STAGE.beats[1].text);
  await expect(input).toHaveValue('Để dành góp ý này');
  await page.reload();
  await panel.getByRole('button', {name: /Xem 4 việc/}).click();
  await expect(panel.getByText('Đã kiểm tra lời đọc')).toBeVisible();
  execFileSync('python3', [path.join(root, 'tools/script.py'), 'approve', project]);
  await expect(panel.getByRole('button', {name: /Hình ảnh & giọng đọc/})).toBeVisible();
  await expect(input).toHaveValue('Để dành góp ý này');
  writeFileSync(path.join(project, 'storyboard.json'), JSON.stringify({template: 'story', scenes: [
    {id: 'hook', duration: 2, caption: 'Mở đầu'}, {id: 'pain', duration: 2, caption: 'Nỗi đau'},
  ]}));
  await expect(panel.getByRole('button', {name: /Dựng cảnh/})).toBeVisible();
  await page.getByRole('radio', {name: 'Kịch bản', exact: true}).click();
  await panel.getByRole('button', {name: /Xem 2 việc/}).click();
  await panel.getByRole('button', {name: 'Cảnh 2'}).click();
  await expect(page.getByRole('slider', {name: 'Tua xem trước'})).toHaveValue('60', {timeout: 15000});
  await expect(input).toHaveValue('Để dành góp ý này');
});
