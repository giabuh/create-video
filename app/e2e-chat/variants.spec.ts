import {rm} from 'node:fs/promises';
import path from 'node:path';
import {expect, test, type Page} from '@playwright/test';
import type {ChatMeta} from '../shared/types.ts';

async function project(page: Page) {
  const root = 'e2e-chat-variants-' + Date.now();
  const projects = path.resolve(import.meta.dirname, '../../projects');
  const post = (url: string, data: object) => page.request.post('/api/' + url, {data});
  const chats = async () => ((await (await page.request.get('/api/chats')).json()) as ChatMeta[]).filter(c => c.slug === root);
  expect((await post('projects', {name: root})).status()).toBe(201);
  async function close() {
    await page.goto('about:blank');
    for (const chat of await chats()) {
      await post('chats/' + chat.id + '/stop', {});
      await expect.poll(async () => (await (await page.request.get('/api/chats/' + chat.id)).json()).live).toBeUndefined();
    }
    const group = await (await page.request.get('/api/projects/' + root + '/variants')).json();
    for (const {slug} of group.variants) {
      if (slug === root || (slug.startsWith(root + '-v-') && /^[a-z0-9-]+$/.test(slug)))
        await rm(path.join(projects, slug), {recursive: true, force: true});
    }
  }
  return {root, post, chats, close};
}

test('one chat follows the editor while queued work stays with the selected variant', async ({page}) => {
  const {root, post, chats, close} = await project(page);
  const decisions = async (slug: string) => (await (await page.request.get('/api/projects/' + slug + '/workspace')).json()).decisions;
  try {
    const result = await post('projects/' + root + '/variants', {
      action: 'create', mode: 'creative', name: 'Bản thử', pageIds: [], revision: 0,
    });
    expect(result.status()).toBe(201);
    const child = (await result.json()).slug;
    await page.goto('/p/' + root);
    const dock = page.locator('#editor-chat');
    const box = dock.getByLabel('Tin nhắn cho Claude');
    const send = async (text: string) => {
      await expect(box).toBeEditable();
      await box.fill(text);
      await box.press('Enter');
    };
    const button = (name: string) => dock.getByRole('button', {name, exact: true});
    await send('SLOW');
    await expect(button('Bổ sung ngay')).toBeVisible();
    await page.getByRole('button', {name: 'Bản thử', exact: true}).click();
    await expect(page).toHaveURL('/p/' + child);
    await expect(button('Xếp hàng')).toBeVisible();
    await expect(button('Bổ sung ngay')).toHaveCount(0);
    await send('STUDIO_TEST');
    await expect(button('Sửa tin chờ')).toBeVisible();
    await page.getByRole('button', {name: 'Bản gốc', exact: true}).click();
    await expect(page).toHaveURL('/p/' + root);
    await expect(dock).toContainText('Bản thử · STUDIO_TEST');
    await button('Dừng').click();
    await button('Chạy hàng chờ').click();
    await expect.poll(() => decisions(child)).toHaveLength(2);
    expect(await decisions(root)).toHaveLength(0);
    await page.reload();
    await expect(dock.getByRole('link', {name: 'Bản thử'})).toBeVisible();
    expect(await chats()).toHaveLength(1);
    await dock.getByRole('link', {name: 'Bản thử'}).click();
    await expect(page).toHaveURL('/p/' + child);
    await expect(page.getByText('Phong cách nào?', {exact: true})).toBeVisible();
    await dock.getByRole('link', {name: 'So sánh các bản'}).click();
    await expect(button('Chỉ tư vấn')).toBeVisible();
    await send('CHECK_ACCESS');
    await expect(dock.getByText('Claude access manual')).toBeVisible();
    const target = page.getByRole('article').filter({hasText: 'Bản thử'});
    await target.getByRole('button', {name: 'Nhờ AI đề xuất'}).click();
    await expect.poll(async () => {
      const [session] = await chats();
      const {events} = await (await page.request.get('/api/chats/' + session.id)).json();
      return events.filter((event: {kind: string}) => event.kind === 'user').slice(-2);
    }).toMatchObject([{overview: true}, {slug: child}]);
    expect(await chats()).toHaveLength(1);
  } finally {
    await close();
  }
});

test('creating a variant through chat keeps the draft until confirmation and sends to the new variant exactly once', async ({page}) => {
  const {root, chats, close} = await project(page);
  try {
    await page.goto('/p/' + root);
    const box = page.getByLabel('Tin nhắn cho Claude');
    const message = 'Tạo biến thể cho người mới';
    await box.fill(message);
    await box.press('Enter');
    const dialog = page.getByRole('dialog', {name: 'Tạo biến thể'});
    await dialog.getByRole('button', {name: 'Hủy'}).click();
    await expect(box).toHaveValue(message);
    expect(await chats()).toHaveLength(0);
    await box.press('Enter');
    await dialog.getByRole('button', {name: 'Tạo và gửi AI'}).click();
    await expect(page).toHaveURL(new RegExp('/p/' + root + '-v-'));
    await expect(box).toHaveValue('');
    const child = new URL(page.url()).pathname.split('/').at(-1);
    const [session] = await chats();
    const {events} = await (await page.request.get('/api/chats/' + session.id)).json();
    expect(events.filter((e: {kind: string}) => e.kind === 'user')).toMatchObject([
      {slug: child, text: expect.stringContaining(message)},
    ]);
  } finally {
    await close();
  }
});
