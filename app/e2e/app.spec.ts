import {execFileSync} from 'node:child_process';
import {mkdtempSync, readFileSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {expect, test} from '@playwright/test';
import {approveScript} from './scriptFixture.ts';
import type {PreviewResult, ProjectDetail} from '../shared/types.ts';

const API = `${process.env.REEL_API_URL ?? 'http://127.0.0.1:5316'}/api`;
const ROOT = process.env.REEL_ROOT ?? path.resolve(import.meta.dirname, '../..'); // must match the API's data root
const slug = `e2e-${Date.now()}`;
const jpgStem = `e2e-pic-${Date.now()}`;

type Job = {kind: string; project?: string; state: string; error?: string};
const jobs = async (): Promise<Job[]> => (await fetch(`${API}/jobs`)).json();
async function waitJob(kind: string, ms: number): Promise<void> {
  await expect.poll(async () => {
    const j = (await jobs().catch((err:unknown)=>{if(err instanceof TypeError)return []; throw err})).find((x) => x.kind === kind && x.project === slug);
    if (j?.state === 'failed') throw new Error(`${kind} job failed: ${j.error}`);
    return j?.state;
  }, {timeout: ms, intervals: [1000]}).toBe('done');
}
async function libraryKeys(): Promise<string[]> {
  return Object.keys((await (await fetch(`${API}/library`)).json()).data).filter((k) => k.includes(jpgStem));
}

test.describe.configure({mode: 'serial'});

test.beforeAll(async () => {
  const r = await fetch(`${API}/projects`, {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({name: slug})});
  expect(r.status).toBe(201);
  const storyboard = JSON.parse(readFileSync(path.join(ROOT, 'projects/2026-11-20-demo-card-moi/storyboard.json'), 'utf8'));
  const cur = await (await fetch(`${API}/projects/${slug}`)).json();
  const put = await fetch(`${API}/projects/${slug}/storyboard`, {method: 'PUT', headers: {'content-type': 'application/json'}, body: JSON.stringify({storyboard, baseMtime: cur.storyboard.mtime})});
  expect(put.ok,await put.text()).toBe(true);
  approveScript(ROOT, slug); // POST /projects created a brief-stage script.json; the "voice job then render" test needs it approved
});

test.afterAll(async () => {
  for (const k of await libraryKeys()) await fetch(`${API}/library/${encodeURIComponent(k)}`, {method: 'DELETE'});
  rmSync(path.join(ROOT, 'projects', slug), {recursive: true, force: true});
  rmSync(path.join(ROOT, 'inbox/_done', `${jpgStem}.jpg`), {force: true}); // ingest keeps the original here
});

test('projects list shows the scratch project', async ({page}) => {
  await page.goto('/projects');
  await expect(page.getByRole('link', {name: new RegExp(slug)})).toBeVisible();
});

async function expectSideEditor(page: import('@playwright/test').Page) {
  const frame = page.getByTestId('preview-frame');
  await page.getByRole('button',{name:'Tự sửa',exact:true}).click();
  const narration = page.getByRole('textbox', {name: 'Lời đọc', exact: true});
  await expect(narration).toBeVisible();
  await expect(frame).toBeVisible();
  const video = (await frame.boundingBox())!;
  const field = (await narration.boundingBox())!;
  expect(field.x).toBeGreaterThanOrEqual(video.x + video.width);
  expect(field.y).toBeLessThan(video.y + video.height);
}

test('watch screen: player, scene strip, docked chat and the Góp ý cảnh này tag', async ({page}) => {
  await page.goto(`/p/${slug}`);
  const player = page.getByRole('region', {name: 'Xem trước'});
  const ask = page.getByRole('button', {name: 'Góp ý cảnh này'});
  await expect(ask).toBeEnabled({timeout: 30_000}); // enabled only once renderProps exist
  const chat = page.getByLabel('Chat', {exact: true}); // exact: the nav's "Chat với Claude" button also matches
  await expect(chat).toBeVisible();
  await expectSideEditor(page);
  const previewBox = (await player.boundingBox())!;
  const chatBox = (await chat.boundingBox())!;
  expect(chatBox.x).toBeGreaterThanOrEqual(previewBox.x + previewBox.width);
  const workWidth = await chat.evaluate(el => el.parentElement!.clientWidth);
  expect(chatBox.width).toBe(Math.max(304,Math.round(workWidth * 0.25)));
  await page.getByRole('button',{name:'Ẩn chat'}).click();
  await expect(chat).toBeHidden();
  await page.getByRole('button',{name:'Mở chat'}).click();
  await expect(chat).toBeVisible();
  await page.getByRole('button',{name:'Ẩn chỉnh sửa'}).click();
  const divider = page.getByRole('separator', {name: 'Đổi độ rộng chat'});
  await divider.press('Home');
  await expect(chat).toHaveCSS('transform','none');
  const narrowChat = (await chat.boundingBox())!.width;
  const handle = (await divider.boundingBox())!;
  const x = handle.x + handle.width / 2, y = handle.y + handle.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x - 120, y, {steps: 4});
  await page.mouse.up();
  await expect.poll(async()=>(await chat.boundingBox())!.width).toBeGreaterThan(narrowChat + 100);
  await divider.press('ArrowRight');
  expect((await chat.boundingBox())!.width).toBeLessThan(narrowChat + 110);
  await divider.dblclick();
  await expect(chat).toHaveCSS('width', `${chatBox.width}px`);
  await expect(page.getByLabel(/Caption/)).toHaveCount(0); // no manual-editing fields left
  const scenes = page.getByRole('button', {name: /^Tới cảnh /});
  const strip = page.getByRole('group', {name: 'Các cảnh'});
  await expect(strip.locator('video')).toHaveCount(0);
  await expect(scenes.first().locator('img')).toHaveAttribute('src', /^\/library\/thumbs\/.+\.jpg$/);
  await expect(scenes.first().getByText('00:00,0')).toBeVisible();
  await expect(scenes.first().getByTestId('timeline-playhead')).toBeVisible();
  const second = scenes.nth(1);
  await second.click();
  await expect(second).toHaveAttribute('aria-current', 'true', {timeout: 10_000});
  const playhead = second.getByTestId('timeline-playhead');
  const start = (await playhead.boundingBox())!.x;
  const seek = page.getByRole('slider', {name: 'Tua xem trước'});
  for (let i = 0; i < 12; i++) await seek.press('ArrowRight');
  await expect.poll(async () => (await playhead.boundingBox())!.x).toBeGreaterThan(start + 1);
  const input = chat.getByRole('textbox');
  await input.fill('Giữ bản nháp');
  await ask.click();
  await expect(page.getByRole('dialog')).toContainText(/cảnh \S+ · \d+:\d{2}\.\d · khung \d+/);
  await page.getByLabel('Nội dung góp ý').fill('Giảm tốc độ');
  await page.getByRole('button',{name:'Gom yêu cầu'}).click();
  await expect(input).toHaveValue('Giữ bản nháp');
  await divider.press('End');
  const middle = scenes.nth(2);
  await middle.click();
  await expect(middle).toHaveAttribute('aria-current', 'true');
  await expect.poll(async () => { // the strip follows the playhead: it sits mid-strip
    const head = (await middle.getByTestId('timeline-playhead').boundingBox())!, track = (await strip.boundingBox())!;
    return Math.abs(head.x + head.width / 2 - track.x - track.width / 2);
  }).toBeLessThan(3);
  await seek.press('ArrowRight'); // and keeps it there frame by frame, no jump
  await expect.poll(async () => {
    const head = (await middle.getByTestId('timeline-playhead').boundingBox())!, track = (await strip.boundingBox())!;
    return Math.abs(head.x + head.width / 2 - track.x - track.width / 2);
  }).toBeLessThan(3);
  const scroll = () => strip.evaluate((el) => ({left: el.scrollLeft, max: el.scrollWidth - el.clientWidth}));
  await seek.press('Home');
  await expect.poll(async () => (await scroll()).left).toBe(0);
  await seek.press('End');
  await expect.poll(async () => {
    const {left, max} = await scroll();
    return Math.abs(max - left);
  }).toBeLessThan(2);
  await seek.press('Home');
  const play = player.getByRole('button', {name: 'Phát xem trước', exact: true});
  const pause = player.getByRole('button', {name: 'Tạm dừng', exact: true});
  await play.click();
  await expect(pause).toBeVisible();
  const range = (await seek.boundingBox())!;
  await page.mouse.move(range.x + 8, range.y + range.height / 2);
  await page.mouse.down();
  await page.mouse.move(range.x + range.width * .6, range.y + range.height / 2, {steps: 8});
  await expect(play).toBeVisible();
  await expect(scenes.first()).not.toHaveAttribute('aria-current', 'true');
  await page.mouse.up();
  await expect(pause).toBeVisible();
  await pause.click();
  await player.screenshot({path: 'test-results/watch-player.png'});
});

test('landscape preview fits while widening chat', async ({page}) => {
  const size = {width: 1920, height: 1080};
  await page.route(`**/api/projects/${slug}`, async (route) => {
    const response = await route.fetch();
    const detail: ProjectDetail = await response.json();
    await route.fulfill({response, json: {
      ...detail, size, renderProps: detail.renderProps && {...detail.renderProps, ...size},
    }});
  });
  await page.route(`**/api/projects/${slug}/preview`, async (route) => {
    const response = await route.fetch();
    const preview: PreviewResult = await response.json();
    await route.fulfill({response, json: {...preview, renderProps: preview.renderProps && {...preview.renderProps, ...size}}});
  });
  await page.goto(`/p/${slug}`);
  const player = page.getByRole('region', {name: 'Xem trước'});
  const frame = page.getByTestId('preview-frame');
  const chat = page.getByLabel('Chat', {exact: true});
  await expect(frame).toBeVisible();
  expect((await player.boundingBox())!.width).toBeGreaterThan((await chat.boundingBox())!.width);
  await expectSideEditor(page);
  const before = (await frame.boundingBox())!;
  await player.getByRole('button', {name: 'Ẩn chỉnh sửa'}).click();
  await expect(page.getByRole('textbox', {name: 'Lời đọc'})).toBeHidden();
  await expectSideEditor(page);
  await page.getByRole('separator', {name: 'Đổi độ rộng chat'}).press('End');
  const after = (await frame.boundingBox())!;
  expect(after.width).toBeLessThan(before.width);
  expect(after.width / after.height).toBeCloseTo(16 / 9, 2);
  const preview = (await player.boundingBox())!;
  expect(after.x).toBeGreaterThan(preview.x);
  expect(after.x + after.width).toBeLessThan(preview.x + preview.width);
});

test('voice job then render', async ({page}) => {
  test.setTimeout(720_000);
  await page.goto(`/p/${slug}`);
  const voiceCount = page.getByTitle(/\d+ cảnh chưa tạo giọng/);
  await expect(voiceCount).toBeVisible({timeout: 30_000});
  await page.getByRole('button', {name: 'Tạo giọng', exact: true}).click();
  await waitJob('voice', 420_000);
  // the Editor must re-run the preview by itself when the voice job ends (no edit in between)
  await expect(voiceCount).toBeHidden({timeout: 30_000});
  await page.getByRole('button', {name: 'Render', exact: true}).click();
  await waitJob('render', 240_000);
  await page.goto(`/p/${slug}/renders`);
  await expect(page.getByRole('heading', {name: 'reel-v1'})).toBeVisible();
});

test('library upload appears after ingest', async ({page}) => {
  const dir = mkdtempSync(path.join(tmpdir(), 'e2e-'));
  const file = path.join(dir, `${jpgStem}.jpg`);
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', 'color=c=blue:s=320x240', '-frames:v', '1', file]);
  try {
    await page.goto('/library');
    await page.locator('input[type=file]').first().setInputFiles(file);
    await page.getByRole('radio', {name: 'Tất cả'}).last().click(); // orientation filter defaults to portrait
    await page.getByLabel('Tìm media').fill(jpgStem);
    await expect(page.getByRole('button', {name: new RegExp(jpgStem)})).toBeVisible({timeout: 60_000});
  } finally { rmSync(dir, {recursive: true, force: true}); }
});

test('light theme toggle', async ({page}) => {
  await page.goto('/settings');
  await page.getByRole('radio',{name:'Giao diện',exact:true}).click();
  for(const [name,mode] of [['Nhẹ','light'],['Tắt','off'],['Đầy đủ','full']]){
    await page.getByRole('radio',{name,exact:true}).click();
    await expect(page.locator('html')).toHaveAttribute('data-motion',mode);
  }
  await page.getByRole('radio', {name: 'Sáng'}).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await page.goto(`/p/${slug}`);
  await expect(page.getByRole('region', {name: 'Xem trước'})).toHaveCSS('color-scheme', 'light');
});

test('script feedback keeps chat draft and keeps the reading view', async ({page}) => {
  await page.goto(`/p/${slug}`);
  await page.getByRole('navigation',{name:'Các bước sản xuất'}).getByRole('button', {name: 'Kịch bản', exact: true}).click();
  const reading = page.getByRole('button', {name: 'Chỉ lời đọc'});
  await reading.click();
  await page.getByRole('button', {name: 'Dựng', exact: true}).click();
  await page.getByRole('navigation',{name:'Các bước sản xuất'}).getByRole('button', {name: 'Kịch bản', exact: true}).click();
  await expect(reading).toHaveAttribute('aria-pressed', 'true');
  const chat = page.locator('#editor-chat');
  await expect(chat).toBeVisible();
  const workWidth = await chat.evaluate(el => el.parentElement!.clientWidth);
  expect((await chat.boundingBox())!.width).toBe(Math.max(304,Math.round(workWidth * 0.25)));
  await page.setViewportSize({width: 390, height: 844});
  await expect(chat).toBeHidden();
  await page.getByRole('button', {name: 'Góp ý câu này'}).first().click();
  await page.getByLabel('Nội dung góp ý').fill('Góp ý trên điện thoại');
  await page.getByRole('button',{name:'Gom yêu cầu'}).click();
  await expect(page.getByRole('button',{name:/Xem và gửi/})).toBeVisible();
  await page.getByRole('button', {name: 'Chat với AI'}).first().click();
  await expect(chat.getByRole('textbox')).toHaveValue('');
  await chat.getByRole('button', {name: 'Về kịch bản'}).click();
  await expect(reading).toBeVisible();
});

test('many exports load one player until comparison is requested', async ({page}) => {
  await page.route(`**/api/projects/${slug}`, async route => {
    const response = await route.fetch();
    const detail: ProjectDetail = await response.json();
    const versions = Array.from({length: 40}, (_, i) => ({
      n: i + 1, name: `reel-v${i + 1}`, file: `projects/${slug}/v${i + 1}.mp4`, bytes: 12000, mtime: 1000,
      approved: false, published: null, kind: 'final', hasSnapshot: true,
    }));
    await route.fulfill({response, json: {...detail, versions}});
  });
  await page.goto(`/p/${slug}/renders`);
  await expect(page.getByRole('heading', {name: 'reel-v40'})).toBeVisible();
  await expect(page.locator('video')).toHaveCount(1);
  const search = page.getByRole('searchbox', {name: 'Tìm phiên bản'});
  await search.fill('v17');
  await page.getByRole('button', {name: /reel-v17/}).click();
  await expect(page.getByRole('heading', {name: 'reel-v17'})).toBeVisible();
  await expect(page.locator('video')).toHaveCount(1);
  await page.getByRole('button', {name: 'So sánh'}).click();
  await expect(page.locator('video')).toHaveCount(2);
  await page.getByRole('button', {name: 'Đóng so sánh'}).click();
  await expect(page.locator('video')).toHaveCount(1);
  await expect(page.getByRole('heading', {name: 'reel-v17'})).toBeVisible();
});

test('script outline finds Vietnamese lines and copies narration only', async ({page, context}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto(`/p/${slug}`);
  await page.getByRole('navigation',{name:'Các bước sản xuất'}).getByRole('button', {name: 'Kịch bản', exact: true}).click();
  const script = page.getByRole('region', {name: 'Kịch bản', exact: true});
  await script.getByRole('button', {name: /Mục lục/}).click();
  const search = page.getByRole('searchbox', {name: 'Tìm câu'});
  await search.fill('khong-co-cau-nay');
  await expect(page.getByText('Không tìm thấy câu phù hợp.')).toBeVisible();
  await search.fill('nhan tin cho trung tam');
  await search.press('Enter');
  const last = script.getByRole('list', {name: 'Lời kịch bản'}).getByRole('listitem').last();
  await expect(last).toBeInViewport({ratio: 0.8});
  await script.getByRole('button', {name: 'Chỉ lời đọc'}).click();
  await expect(last).toBeInViewport({ratio: 0.8});
  await script.getByRole('button', {name: 'Sao chép toàn bộ lời đọc'}).click();
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toMatch(/^Đăng bài mỗi ngày.*Nhắn tin cho trung tâm ngay hôm nay để biết lịch khai giảng\.$/s);
});

test('script keeps narration and visuals when revisiting the directions and brief', async ({page}) => {
  await page.setViewportSize({width: 1600, height: 900});
  await page.goto(`/p/${slug}`);
  await page.getByRole('navigation',{name:'Các bước sản xuất'}).getByRole('button', {name: 'Kịch bản', exact: true}).click();
  const view = page.getByRole('region', {name: 'Kịch bản', exact: true});
  const stages = page.getByRole('navigation',{name:'Các bước sản xuất'});
  const tab = (name:string) => stages.getByRole('button',{name,exact:true}).click();
  await expect(stages.getByRole('button')).toHaveCount(6);
  const throughline = view.getByText(/Một bài đăng đi xuyên suốt video/);
  await expect(throughline).toBeVisible();
  await expect(view.getByText('Đăng bài mỗi ngày mà vắng khách?')).toBeVisible();
  await view.getByRole('button', {name: 'Chỉ lời đọc'}).click();
  await expect(throughline).toBeHidden();
  await tab('Ý tưởng');
  await expect(view.getByText('Người xem')).toBeVisible();
  await expect(view.getByText('Đã chọn')).toBeVisible();
  await view.getByRole('button', {name: 'Đề nghị đổi hướng · 02'}).click();
  await expect(page.getByLabel('Nội dung góp ý')).toHaveValue(/hướng d2/);
  await page.keyboard.press('Escape');
  await page.setViewportSize({width: 390, height: 844});
  await tab('Kịch bản');
  await view.getByRole('button', {name: 'Chỉ lời đọc'}).click();
  await expect(throughline).toBeVisible();
  await tab('Ý tưởng');
  await expect(view.getByText('Đã chọn')).toBeVisible();
});
