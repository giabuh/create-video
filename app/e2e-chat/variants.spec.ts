import {rm} from 'node:fs/promises';
import path from 'node:path';
import {expect, test, type Page} from '@playwright/test';
import type {ChatMeta} from '../shared/types.ts';

async function project(page: Page) {
  const root = 'e2e-chat-variants-' + Date.now();
  const projects = path.resolve(import.meta.dirname, '../../projects');
  const post = (url: string, data: object) => page.request.post('/api/' + url, {data});
  const chats = async () => ((await (await page.request.get('/api/chats')).json()) as ChatMeta[]).filter((c) => c.slug === root);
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
      action: 'create',
      mode: 'creative',
      name: 'Bản thử',
      pageIds: [],
      revision: 0,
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
    await expect
      .poll(async () => {
        const [session] = await chats();
        const {events} = await (await page.request.get('/api/chats/' + session.id)).json();
        return events.filter((event: {kind: string}) => event.kind === 'user').slice(-2);
      })
      .toMatchObject([{overview: true}, {slug: child}]);
    expect(await chats()).toHaveLength(1);
  } finally {
    await close();
  }
});

test('creating a variant through chat keeps the draft until confirmation and sends to the new variant exactly once', async ({
  page,
}) => {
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

test('multi-video proposals run independently and link back to the project discussion', async ({page}) => {
  const {root, post, chats, close} = await project(page);
  try {
    const result = await post('projects/' + root + '/variants', {
      action: 'create',
      mode: 'creative',
      name: 'Bản thử',
      pageIds: [],
      revision: 0,
    });
    expect(result.status()).toBe(201);
    const child = (await result.json()).slug;
    await page.goto('/p/' + root + '?overview=1');
    await expect(page.getByLabel('Tin nhắn cho Claude')).toBeEditable();
    await page.getByPlaceholder('Nội dung cần giới thiệu cho các Page').fill('SLOW');
    await page.getByRole('button', {name: 'Đề xuất cho 2 video'}).click();
    await expect
      .poll(async () => {
        const sessions = await chats();
        return Promise.all(
          sessions.map(async (c) => {
            const {live, events} = await (await page.request.get('/api/chats/' + c.id)).json();
            return live && events.filter((e: {kind: string}) => e.kind === 'user').at(-1)?.slug;
          }),
        ).then((slugs) => slugs.sort());
      })
      .toEqual([root, child].sort());
    const dock = page.locator('#editor-chat');
    await dock.getByRole('button', {name: 'Đang làm · Bản thử'}).click();
    await dock.getByRole('button', {name: 'Về hội thoại gốc'}).click();
    await expect(dock.getByRole('button', {name: 'Đang làm · Bản thử'})).toBeVisible();
  } finally {
    await close();
  }
});

test('a Page with multiple videos requires an explicit edit target', async ({page}) => {
  const {root, post, chats, close} = await project(page);
  try {
    const {slug} = await (
      await post('projects/' + root + '/variants', {action: 'create', mode: 'creative', name: 'Bản thử', pageIds: [], revision: 0})
    ).json();
    await page.route('**/api/projects/*/variants', async (route) => {
      const response = await route.fetch();
      const group = await response.json();
      group.pages = [{id: 'p', name: 'Page Demo'}];
      for (const v of group.variants) v.pageIds = ['p'];
      await route.fulfill({response, json: group});
    });
    await page.goto('/p/' + root);
    const box = page.getByLabel('Tin nhắn cho Claude');
    await box.fill('Sửa mở đầu cho Page Demo');
    await box.press('Enter');
    const dialog = page.getByRole('dialog', {name: 'Chọn video cần sửa'});
    await expect(dialog).toBeVisible();
    expect(await chats()).toHaveLength(0);
    await dialog.getByRole('button', {name: /Bản thử/}).click();
    await expect(page).toHaveURL('/p/' + slug);
    const [session] = await chats();
    const {events} = await (await page.request.get('/api/chats/' + session.id)).json();
    expect(events.filter((e: {kind: string}) => e.kind === 'user')).toMatchObject([{slug}]);
  } finally {
    await close();
  }
});

for (const engine of ['claude', 'codex'] as const) {
  test('/bien-the opens the variant picker and sends only to the confirmed draft with ' + engine, async ({page}) => {
    const {root, post, chats, close} = await project(page);
    try {
      if (engine === 'codex') expect((await post('chats', {slug: root, engine})).ok()).toBe(true);
      await page.goto('/p/' + root + (engine === 'codex' ? '?overview=1' : ''));
      const box = page.getByLabel('Tin nhắn cho ' + (engine === 'codex' ? 'Codex' : 'Claude'));
      await box.fill('/');
      const option = page.getByRole('option', {name: /\/bien-the/});
      await expect(option).toBeVisible();
      await option.click();
      await expect(box).toHaveValue('/bien-the ');
      if (engine === 'codex') await box.fill('/bien-the nhanh cho người mới');
      await box.press('Enter');
      const dialog = page.getByRole('dialog', {name: 'Tạo biến thể'});
      await expect(dialog.getByRole('radio', {name: engine === 'codex' ? /Nhanh/ : /Sáng tạo/})).toBeChecked();
      await dialog.getByRole('button', {name: 'Hủy'}).click();
      await expect(box).toHaveValue(/^\/bien-the /);
      const group = async () => (await (await page.request.get('/api/projects/' + root + '/variants')).json()).variants;
      expect(await group()).toHaveLength(1);
      await box.press('Enter');
      await dialog.getByRole('button', {name: 'Tạo và gửi AI'}).click();
      await expect(page).toHaveURL(new RegExp('/p/' + root + '-v-'));
      const variants = await group();
      expect(variants).toHaveLength(2);
      expect(variants[1]).toMatchObject({source: root, mode: engine === 'codex' ? 'quick' : 'creative'});
      const [session] = await chats();
      const events = async () => (await (await page.request.get('/api/chats/' + session.id)).json()).events;
      await expect
        .poll(async () =>
          (await events())
            .filter((e: {kind: string}) => e.kind === 'text')
            .map((e: {text: string}) => e.text)
            .join(' '),
        )
        .toContain((engine === 'codex' ? '.agents' : '.claude') + '/skills/bien-the/SKILL.md');
      expect((await events()).filter((e: {kind: string}) => e.kind === 'user')).toMatchObject([
        {slug: variants[1].slug, text: expect.stringContaining('projects/' + variants[1].slug)},
      ]);
      await expect(box).toHaveValue('');
      await box.fill('/bien-the hoàn toàn mới cho chủ cửa hàng');
      await box.press('Enter');
      await expect(dialog.getByRole('radio', {name: /Hoàn toàn mới/})).toBeChecked();
      await dialog.getByRole('combobox', {name: 'Video nguồn'}).click();
      await page.getByRole('option', {name: /Bản gốc/}).click();
      await dialog.getByRole('button', {name: 'Tạo và gửi AI'}).click();
      await expect.poll(async () => (await group()).length).toBe(3);
      const all = await group();
      expect(all.slice(0, 2)).toEqual(variants);
      expect(all[2]).toMatchObject({name: 'Biến thể 3', source: root, mode: 'fresh'});
      await expect(page).toHaveURL('/p/' + all[2].slug);
      await expect
        .poll(async () => (await events()).filter((e: {kind: string}) => e.kind === 'user').map((e: {slug: string}) => e.slug))
        .toEqual([variants[1].slug, all[2].slug]);
    } finally {
      await close();
    }
  });
}
