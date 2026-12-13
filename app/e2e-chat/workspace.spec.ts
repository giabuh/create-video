import {readFileSync, rmSync, writeFileSync} from 'node:fs';
import path from 'node:path';
import {test, expect, type Page} from '@playwright/test';
import {approveScript} from '../e2e/scriptFixture.ts';

const root = path.resolve(import.meta.dirname, '../..');
let slug: string, dir: string, board: string;
test.beforeEach(() => {
  slug = 'e2e-studio-' + Date.now();
  dir = path.join(root, 'projects', slug);
  board = path.join(dir, 'storyboard.json');
});
const state = () => JSON.parse(readFileSync(path.join(dir, 'workspace.json'), 'utf8'));
const read = () => JSON.parse(readFileSync(board, 'utf8'));
const button = (page: Page, name: string) => page.getByRole('button', {name, exact: true});
const project = async (page: Page) => {
  expect((await page.request.post('/api/projects', {data: {name: slug}})).ok()).toBe(true);
  approveScript(root, slug);
  await page.goto('/p/' + slug);
};
test.afterEach(async ({page}) => {
  await expect
    .poll(async () => {
      const chats = await (await page.request.get('/api/chats')).json();
      for (const chat of chats.filter((c: {slug: string}) => c.slug === slug)) {
        if ((await (await page.request.get('/api/chats/' + chat.id)).json()).live) return true;
      }
      return false;
    })
    .toBe(false);
  await page.goto('about:blank');
  rmSync(dir, {recursive: true, force: true});
});

test('decisions and proposals survive reload and handoff, last answer resumes once', async ({page}) => {
  await project(page);
  await button(page, 'Kịch bản').first().click();
  const box = page.getByLabel('Tin nhắn cho Claude');
  await box.fill('STUDIO_TEST');
  await box.press('Enter');
  await expect(page.getByText('Phong cách nào?', {exact: true})).toBeVisible();
  await expect(page.getByText('Bạn đang chờ tin nhắn đầu tiên?')).toBeVisible();
  await expect(page.locator('#editor-chat')).not.toContainText('Bạn đang chờ tin nhắn đầu tiên?');
  await button(page, 'Tối giản').click();
  await button(page, 'Xác nhận').first().click();
  await expect(page.getByText('Phong cách nào?', {exact: true})).toHaveCount(0);
  await page.reload();
  await expect(page.getByText('Dùng nhạc?', {exact: true})).toBeVisible();
  await box.fill('Bản nháp khi bàn giao');
  await page.getByTitle('Chuyển trợ lý').click();
  await page.getByRole('menuitem', {name: 'Bàn giao cho Codex'}).click();
  await expect(page.getByLabel('Tin nhắn cho Codex')).toBeEditable();
  await expect(page.getByLabel('Tin nhắn cho Codex')).toHaveValue('Bản nháp khi bàn giao');
  await button(page, 'Không').click();
  await button(page, 'Xác nhận').click();
  await expect.poll(() => state().notes.filter((n: {sent?: unknown}) => !!n.sent)).toHaveLength(1);
  expect(state().answers).toEqual({'Phong cách nào?': 'Tối giản', 'Dùng nhạc?': 'Không'});
  expect(state().notes[0].sent.engine).toBe('codex');
  const sent = state().notes[0];
  const chat = await (await page.request.get('/api/chats/' + sent.sent.chatId)).json();
  await expect
    .poll(async () =>
      (await (await page.request.get('/api/chats/' + sent.sent.chatId)).json()).events.filter(
        (event: {requestId: string}) => event.requestId === sent.id,
      ),
    )
    .toHaveLength(1);
  const retry = await page.request.post('/api/chats/' + sent.sent.chatId + '/messages', {
    data: {
      requestId: sent.id,
      slug,
      text: sent.text,
      account: chat.chat.account,
      noteIds: [sent.id],
    },
  });
  expect(retry.status()).toBe(202);
  const replay = await (await page.request.get('/api/chats/' + sent.sent.chatId)).json();
  expect(replay.events.filter((event: {requestId: string}) => event.requestId === sent.id)).toHaveLength(1);
  await button(page, 'Kịch bản').first().click();
  await button(page, 'Chấp nhận').first().click();
  await expect.poll(() => JSON.parse(readFileSync(path.join(dir, 'script.json'), 'utf8')).status).toBe('writing');
  await expect.poll(() => state().proposals).toHaveLength(0);
  const accepted = page.getByText('Bạn đang chờ tin nhắn đầu tiên?', {exact: true});
  await expect(accepted).toHaveCount(1);
  await expect(accepted).toBeVisible();
  expect(state().decisions).toHaveLength(0);
});

test('grouped edits queue once while busy and conflicting fields keep independent remote work', async ({page}) => {
  await project(page);
  writeFileSync(
    board,
    JSON.stringify({
      template: 'story',
      scenes: [
        {id: 'hook', duration: 3, caption: 'Câu đầu'},
        {id: 'pain', duration: 3, caption: 'Câu hai'},
        {id: 'proof', duration: 3, caption: 'Câu ba'},
      ],
    }),
  );
  await page.reload();
  await button(page, 'Dựng').click();
  await button(page, 'Tự sửa').click();
  const box = page.getByLabel('Tin nhắn cho Claude');
  await box.fill('SLOW');
  await box.press('Enter');
  await expect(button(page, 'Bổ sung ngay')).toBeVisible();
  await box.fill('Bản đang gõ');
  const caption = page.getByLabel('Chữ hiện trên màn hình');
  await caption.fill('Tôi sửa');
  for (const n of [0, 1]) {
    await page
      .getByRole('button', {name: /^Tới cảnh /})
      .nth(n)
      .click();
    await button(page, 'Góp ý cảnh này').click();
    await page.getByLabel('Nội dung góp ý').fill('Góp ý ' + n);
    await button(page, 'Gom yêu cầu').click();
    await expect(button(page, n + 1 + ' · Xem và gửi')).toBeVisible();
  }
  await button(page, '2 · Xem và gửi').click();
  await button(page, 'Gửi 2 yêu cầu').click();
  await expect(button(page, 'Sửa tin chờ')).toHaveCount(1);
  await expect(box).toHaveValue('Bản đang gõ');
  expect(state().notes.map((n: {scene: string}) => n.scene)).toEqual(['hook', 'pain']);
  expect(state().notes[0].sent.chatId).toBe(state().notes[1].sent.chatId);
  const remote = read();
  expect(remote.scenes[0].caption).toBe('Câu đầu');
  remote.scenes[0].caption = 'AI sửa';
  remote.scenes[2].caption = 'AI sửa riêng';
  writeFileSync(board, JSON.stringify(remote));
  await button(page, 'Dừng').click();
  const dialog = page.getByRole('dialog', {name: 'Cùng sửa một nội dung'});
  await expect(dialog).toContainText('AI sửa');
  await expect(dialog).toContainText('Tôi sửa');
  await button(page, 'Giữ bản của tôi').click();
  await expect.poll(() => read().scenes.map((v: {caption: string}) => v.caption)).toEqual(['Tôi sửa', 'Câu hai', 'AI sửa riêng']);
  await expect(box).toHaveValue('Bản đang gõ');
  await page.reload();
  await button(page, 'Timeline nâng cao').click();
  await expect(page.getByRole('group', {name: 'Dòng thời gian'}).getByRole('button', {name: /Góp ý tại/})).toHaveCount(2);
});

test('a native question stays in the workspace with unambiguous answers', async ({page}) => {
  await project(page);
  const box = page.getByLabel('Tin nhắn cho Claude');
  await box.fill('ASK_STYLE');
  await box.press('Enter');
  const form = page.locator('form').filter({hasText: 'Bạn muốn dùng phong cách nào?'});
  await expect(form).toBeVisible();
  await expect(page.locator('#editor-chat')).not.toContainText('Bạn muốn dùng phong cách nào?');
  const send = form.getByRole('button', {name: 'Gửi câu trả lời'});
  const custom = form.getByRole('textbox');
  const preset = form.getByRole('radio', {name: /Giao diện/});
  await expect(send).toBeDisabled();
  await preset.check();
  await custom.fill('Tự chọn');
  await expect(preset).not.toBeChecked();
  await preset.check();
  await expect(custom).toHaveValue('');
  const summary = page.locator('summary').filter({hasText: 'Chờ bạn quyết định'});
  await summary.click();
  await expect(form).toBeHidden();
  await summary.click();
  await expect(preset).toBeChecked();
  await send.click();
  await expect(form).toHaveCount(0);
  await expect(page.locator('#editor-chat')).toContainText('Giao diện (Khuyên dùng)');
});
