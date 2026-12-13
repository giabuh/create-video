import {expect, test} from '@playwright/test';

test('a new motion can arrive after its scene without losing the page or playhead', async ({page, request}) => {
  const slug = 'live-preview-test';
  const url = '/assets/preview.json';
  const manifest = await (await request.get(url)).json();
  const original = manifest['src/previewRuntime.ts'].file;
  let version = 1;
  const scene = {id: 'hook', start: 0, duration: 30, motion: [] as {component: string; props: {src: string}}[]};
  const renderProps = {width: 1080, height: 1920, fps: 30, totalSeconds: 30, scenes: [scene], brand: {colors: {background: '#fff'}}};
  const storyboard = {mtime: 1, data: {scenes: [scene]}};
  const project = `/api/projects/${slug}`;
  await page.route('/library/thumbs/sample.jpg', r => r.fulfill({
    contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="200"/>',
  }));
  await page.route(project, r => r.fulfill({json: {slug, storyboard, renderProps, stale: [], versions: [], meta: {}}}));
  await page.route(project + '/script', r => r.fulfill({json: {script: null}}));
  await page.route(project + '/preview', r => r.fulfill({json: {ok: true, renderProps, stale: [], errors: []}}));
  await page.route(project + '/validate', r => r.fulfill({json: {errors: [], warnings: []}}));
  await page.route(url, r => r.fulfill({json: {'src/previewRuntime.ts': {file: `assets/test-${version}.js`}}}));
  await page.route('**/assets/test-*.js', r => r.fulfill({
    contentType: 'text/javascript',
    body: `export {Player} from '/${original}';
      export const loadVideoMotion = async slug => { if (slug !== '${slug}') throw Error(slug) };
      export const hasMotion = () => ${version > 1};
      export const Reel = p => 'Build ${version} ' + (p.scenes[0].motion[0]?.component ?? 'original');`,
  }));
  await page.addInitScript(() => {
    const Source = window.EventSource;
    window.EventSource = class extends Source {
      constructor(url: string | URL) {
        super(url);
        window.addEventListener('preview-built', () => this.dispatchEvent(new MessageEvent('message', {
          data: JSON.stringify({type: 'changed', path: 'app/dist/assets/preview.json'}),
        })));
        window.addEventListener('edit-scene', () => this.dispatchEvent(new MessageEvent('message', {
          data: JSON.stringify({type: 'changed', path: 'projects/live-preview-test/storyboard.json'}),
        })));
      }
    };
  });
  await page.goto('/p/' + slug);
  const frame = page.getByTestId('preview-frame');
  await expect(frame).toContainText('Build 1 original');
  const slider = page.getByRole('slider', {name: 'Tua xem trước'});
  await slider.press('ArrowRight');
  await expect(slider).toHaveValue('1');
  const header = await page.locator('header').first().elementHandle();
  scene.motion.push({component: slug + '/Shot', props: {src: 'sample.mp4'}});
  storyboard.mtime++;
  await page.evaluate(() => window.dispatchEvent(new Event('edit-scene')));
  await expect(page.getByText('Đã sửa cảnh 1',{exact:true})).toBeVisible();
  await expect(frame).toContainText('Build 1 original');
  const strip = page.getByRole('group', {name: 'Các cảnh'});
  await expect(strip.locator('img')).toHaveAttribute('src', '/library/thumbs/sample.jpg');
  await expect(strip.getByText('Shot')).toHaveCount(0);
  const built = () => page.evaluate(() => window.dispatchEvent(new Event('preview-built')));
  for (version of [2, 3]) {
    await built();
    await expect(frame).toContainText(`Build ${version} ${slug}/Shot`, {timeout: 10_000});
    await expect(slider).toHaveValue('1');
    expect(await header!.evaluate(el => el.isConnected)).toBe(true);
    await expect(page.getByText('Tải lại')).toHaveCount(0);
  }
  await page.getByRole('button', {name: 'Phát xem trước'}).click();
  version = 4;
  await built();
  await expect(frame).toContainText('Build 4', {timeout: 10_000});
  await expect(page.getByRole('button', {name: 'Tạm dừng', exact: true})).toBeVisible();
});
