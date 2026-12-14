import {test, expect} from '@playwright/test';

// Browser tests use the real routes against a private data root, never the creator's folders.
import {makeTestRoot} from '../server/testRoot.ts';
import {createApp} from '../server/app.ts';
import {EventBus} from '../server/events.ts';
import {JobQueue} from '../server/jobs.ts';
import {ChatService} from '../server/chat/service.ts';
import {rm, writeFile} from 'node:fs/promises';

test('share an export, record a post and split the second Page without leaving the editor', async ({page, baseURL}) => {
  const root = await makeTestRoot();
  const bus = new EventBus();
  const worker = {
    request: async () => ({ok: true}),
    status: () => ({state: 'idle' as const, device: null, error: null}),
    start() {},
    stop() {},
  };
  const app = createApp({bus, jobs: new JobQueue(bus), worker, chat: new ChatService(bus), ports: [Number(new URL(baseURL!).port)]});
  try {
    await writeFile(
      root + '/brands/demo/brand.json',
      JSON.stringify({
        name: 'Demo',
        colors: {primary: '#111', accent: '#333', text: '#222', background: '#fff'},
        pages: [],
      }),
    );
    await writeFile(root + '/projects/p1/reel-v3.mp4', 'sample');
    await page.route(
      (url) => url.pathname.startsWith('/api/'),
      async (route) => {
        const req = route.request(),
          url = new URL(req.url());
        if (url.pathname === '/api/events') return route.fulfill({contentType: 'text/event-stream', body: ': test\n\n'});
        const response = await app.request(req.url(), {
          method: req.method(),
          headers: {...req.headers(), host: url.host},
          body: req.postData() ?? undefined,
        });
        await route.fulfill({
          status: response.status,
          headers: Object.fromEntries(response.headers),
          body: Buffer.from(await response.arrayBuffer()),
        });
      },
    );
    await page.goto('/p/p1');
    const click = (name: string) => page.getByRole('button', {name, exact: true}).first().click({timeout: 6000});
    await click('Tổng quan');
    await expect(page.locator('#editor-chat')).toBeVisible();
    await click('Ẩn chat');
    await expect(page.getByRole('button', {name: 'Mở chat'}).first()).toBeVisible();
    await click('Mở chat');
    await expect(page.locator('#editor-chat')).toBeVisible();
    for (const name of ['Page A', 'Page B']) {
      await click('Thêm Page');
      await page.getByRole('dialog').getByLabel('Tên Page').fill(name);
      await click('Lưu Page');
      await expect(page.getByText(name + ' chưa có video')).toBeVisible();
    }
    await click('Ẩn danh sách Page');
    await click('Gán Page');
    await page.getByLabel('Page A', {exact: true}).check();
    await page.getByLabel('Page B', {exact: true}).check();
    await click('Lưu Page');
    await click('Ghi nhận bài đăng');
    await click('Lưu bài đăng');
    await expect(page.getByText(/Page A · reel-v3/)).toBeVisible();
    await click('Sửa riêng Page');
    await page.getByLabel('Page B', {exact: true}).check();
    await click('Tách bản riêng');
    await expect(page.getByText('2 biến thể', {exact: false})).toBeVisible();
    await click('Page B');
    await expect(page).toHaveURL(/p1-v-/);
    await click('Tổng quan');
    await expect(page.getByText(/Page A · reel-v3/)).toBeVisible();
    await click('Thêm biến thể');
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('button', {name: 'Tạo biến thể', exact: true})).toBeDisabled();
    await dialog.getByRole('combobox', {name: 'Video nguồn'}).click();
    await page.getByRole('option', {name: /Page A/}).click();
    await dialog.getByRole('button', {name: 'Dùng chung video'}).click();
    await expect(dialog.getByLabel('Page A', {exact: true})).toBeChecked();
    await dialog.getByRole('button', {name: 'Hủy'}).click();
    await expect(dialog).toBeHidden();
    await click('Quản lý Page');
    for (const name of ['Page C', 'Page D']) {
      await click('Thêm Page');
      await page.getByRole('dialog').getByLabel('Tên Page').fill(name);
      await click('Lưu Page');
      await expect(page.getByText(name + ' chưa có video')).toBeVisible();
    }
    await page.reload();
    await expect(page.getByText('Page C chưa có video')).toBeVisible();
    await page.getByText('Page C chưa có video').locator('../..').getByRole('button', {name: 'Tạo biến thể'}).click();
    await dialog.getByLabel('Page D', {exact: true}).check();
    await dialog.getByRole('button', {name: 'Tạo biến thể', exact: true}).click();
    await expect(page.getByText(/4 biến thể.*4 trong 4 Page/)).toBeVisible();
    await page.reload();
    await expect(page.getByText(/Page A · reel-v3/)).toBeVisible();
    await page.setViewportSize({width: 390, height: 844});
    await expect(page.getByText('Video trong dự án')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  } finally {
    await page.close();
    await rm(root, {recursive: true, force: true});
  }
});

test('add a creative variant from the left toolbar and keep the chat docked', async ({page}) => {
  const fake = {
    root: 'variant-ui',
    revision: 0,
    brand: 'demo',
    pages: [
      {id: 'a', name: 'Page A'},
      {id: 'b', name: 'Page B'},
    ],
    posts: [],
    variants: [{slug: 'variant-ui', name: 'Bản gốc', pageIds: [], status: 'brief', directions: [], versions: [], hook: ''}],
  };
  await page.route('**/api/projects/variant-ui', (route) =>
    route.fulfill({
      json: {
        slug: fake.root,
        storyboard: {data: {scenes: []}, mtime: 1},
        timings: null,
        renderProps: null,
        stale: [],
        versions: [],
        meta: {approved: null, renders: {}},
        size: {width: 1080, height: 1920},
      },
    }),
  );
  await page.route('**/api/projects/variant-ui/variants', (route) => route.fulfill({json: fake}));
  await page.goto('/p/variant-ui');
  await page.getByRole('button', {name: 'Thêm biến thể'}).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('radio', {name: /Sáng tạo/})).toBeChecked();
  await dialog.getByLabel('Page A').check();
  await dialog.getByLabel('Page B').check();
  await expect(dialog.getByLabel('Mỗi Page một biến thể')).toBeChecked();
  await page.keyboard.press('Escape');
  await expect(page.locator('#editor-chat')).toBeVisible();
});
