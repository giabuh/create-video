import {readFileSync, rmSync, writeFileSync} from 'node:fs';
import path from 'node:path';
import {expect, test} from '@playwright/test';
import {approveScript, WRITING_STAGE} from './scriptFixture.ts';

const root = process.env.REEL_ROOT ?? path.resolve(import.meta.dirname, '../..');
const slug = 'e2e-media-' + Date.now();
const dir = path.join(root, 'projects', slug);
const board = path.join(dir, 'storyboard.json');
const read = () => JSON.parse(readFileSync(board, 'utf8'));
test.afterAll(() => rmSync(dir, {recursive: true, force: true}));

test('stage 3 keeps media selections, voice controls and annotations through playback and review', async ({page}) => {
  await page.setViewportSize({width: 1440, height: 900});
  const button = (name: string) => page.getByRole('button', {name, exact: true});
  const api = '/api/projects/' + slug;
  expect((await page.request.post('/api/projects', {data: {name: slug}})).status()).toBe(201);
  const lib = await (await page.request.get('/api/library')).json();
  const file = Object.keys(lib.data).find((key) => lib.data[key].type === 'image')!;
  const music = (await (await page.request.get('/api/music')).json())[0].name;
  expect(file).toBeTruthy();
  approveScript(root, slug);
  writeFileSync(
    board,
    JSON.stringify({
      template: 'story',
      music: {file: music, volume: 0.3},
      scenes: [{id: 'hook', duration: 4, caption: WRITING_STAGE.beats[0].text}],
    }),
  );
  await page.goto('/p/' + slug);
  await button('Hình ảnh & giọng').click();
  await button('Chọn tư liệu').click();
  await page.getByLabel('Tìm tư liệu').fill(file);
  await page.getByTitle(file, {exact: true}).click();
  await button('Dùng tư liệu này').click();
  await expect.poll(() => read().scenes[0].media?.[0]?.src, {timeout: 15000}).toBe(file);
  const speed = page.getByRole('slider', {name: /Tốc độ/});
  await speed.press('ArrowRight');
  await page.getByLabel('Âm lượng nhạc').press('ArrowRight');
  await expect.poll(() => read().music.volume, {timeout: 15000}).toBe(0.31);
  expect(read().tts.speed).toBeGreaterThan(0);
  await expect(page.getByLabel('Nhạc nền', {exact: true})).toHaveAttribute('src', '/music/' + encodeURIComponent(music));
  await page.route('/api/voices/try', (route) => route.fulfill({json: {id: 'try-test'}}));
  const request = page.waitForRequest('**/api/voices/try');
  await button('Tạo bản nghe thử').click();
  const sample = (await request).postDataJSON();
  expect(sample.text).toBe(WRITING_STAGE.beats[0].text);
  expect(sample.variants[0].speed).toBe(read().tts.speed);
  await button('Dựng').click();
  await expect(button('Đổi tư liệu')).toBeVisible();
  await button('Đổi tư liệu').click();
  await expect(page.getByRole('dialog')).toContainText('Tư liệu · hook');
  await page.getByRole('dialog').getByRole('button', {name: 'Đóng', exact: true}).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  const pin = button('Ghim góp ý trên khung hình');
  await expect(pin).toBeEnabled();
  // Keep the browser test independent of GPU availability. Frame revision validation has its own route tests.
  const png = await page.getByTestId('preview-frame').screenshot();
  await page.route('**/chat-frame/*', (route) => route.fulfill({contentType: 'image/png', body: png}));
  await pin.click();
  const canvas = page.getByLabel('Chú thích lên khung hình');
  await expect(canvas).toBeVisible();
  const rect = (await canvas.boundingBox())!;
  for (const name of ['Khung', 'Mũi tên']) {
    await page.getByRole('radio', {name, exact: true}).click();
    await page.mouse.move(rect.x + 10, rect.y + 10);
    await page.mouse.down();
    await page.mouse.move(rect.x + 80, rect.y + 100, {steps: 5});
    await page.mouse.up();
  }
  await page.getByPlaceholder('Chỉ khung này').fill('2');
  await button('Viết góp ý').click();
  await page.getByLabel('Nội dung góp ý').fill('Chỉnh vùng đánh dấu');
  await button('Gom yêu cầu').click();
  await expect(button('1 · Xem và gửi')).toBeVisible();
  const {notes} = await (await page.request.get(api + '/workspace')).json();
  expect(notes[0]).toMatchObject({scene: 'hook', at: 0, until: 2});
  expect(notes[0].context).toMatch(/Ghim.*Khung.*Mũi tên/);
  expect((await page.request.get(api + '/workspace/images/' + notes[0].id)).headers()['content-type']).toBe('image/jpeg');
  await button('Kiểm tra').click();
  await expect(page.getByText('Chỉnh vùng đánh dấu')).toBeVisible();
  await button('Xuất').click();
  await expect(page.getByRole('heading', {name: 'Bản render (0)'})).toBeVisible();
  await page.reload();
  await expect(button('Đổi tư liệu')).toBeVisible();
  await button('Hình ảnh & giọng').click();
  await expect(page.getByText(file, {exact: false}).first()).toBeVisible();
});
