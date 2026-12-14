#!/usr/bin/env node
// Effects gallery clips: node tools/samples.mjs [--force] [--only transition/cube | --only scene/<Id>]  (make samples)
// Renders studio composition "Sample" per item into samples/<group>/<name>.mp4 and writes samples/index.json.
// Scene templates (studio/src/scenes/<Id>/meta.json): one clip per layout and video style, samples/scene/<Id>~<layout>~<style>.mp4.
import {spawnSync} from 'node:child_process';
import {existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const studio = path.join(root, 'studio'), out = path.join(root, 'samples');
const args = process.argv.slice(2);
const force = args.includes('--force');
const only = args.includes('--only') ? args[args.indexOf('--only') + 1] : null;
if (args.includes('--only') && !only) { console.error('--only cần dạng group/name, VD: transition/cube'); process.exit(1); }

const transitions = [
  ['cut', 'Cắt thẳng', 'Đổi cảnh tức thì, không hiệu ứng. Hợp nhịp nhanh, dồn dập.'],
  ['fade', 'Mờ dần', 'Cảnh mới hiện dần lên trên cảnh cũ. Êm, hợp chuyển ý nhẹ nhàng.'],
  ['slide', 'Trượt vào', 'Cảnh mới trượt từ phải đè lên cảnh cũ. Gọn, hợp sang ý tiếp theo.'],
  ['push', 'Đẩy', 'Cảnh mới đẩy cảnh cũ ra khỏi khung kèm tia sáng. Mạnh, hợp điểm nhấn.'],
  ['cube', 'Khối lập phương', 'Hai cảnh là hai mặt khối xoay 3D. Nổi bật, hợp đổi chủ đề.'],
  ['wipe', 'Quét chéo', 'Cảnh mới quét từ góc dưới trái qua cảnh cũ. Hiện đại, hợp chuyển ý nhanh.'],
  ['flip', 'Lật', 'Cảnh cũ lật mặt để lộ cảnh mới. Hợp so sánh trước/sau.'],
  ['clockWipe', 'Quét đồng hồ', 'Cảnh mới lộ ra theo kim đồng hồ. Hợp mở màn hoặc đếm mốc thời gian.'],
];
const anims = [
  ['fade', 'Mờ vào', 'Lớp hiện dần từ trong suốt. Kiểu an toàn, dùng được cho mọi thẻ.'],
  ['slide-up', 'Trượt lên', 'Lớp trượt từ dưới lên. Hợp thông tin phụ, tên, giá.'],
  ['slide-down', 'Trượt xuống', 'Lớp trượt từ trên xuống. Hợp tiêu đề, thông báo.'],
  ['slide-left', 'Trượt từ phải sang', 'Lớp trượt vào từ mép phải. Hợp danh sách, ý nối tiếp.'],
  ['slide-right', 'Trượt từ trái sang', 'Lớp trượt vào từ mép trái. Hợp nhãn, thanh tên.'],
  ['pop', 'Bật ra', 'Lớp phóng to bật ra rồi chững lại. Vui, hợp ưu đãi, nhãn nổi bật.'],
  ['zoom', 'Zoom vào', 'Lớp từ to thu nhỏ về đúng cỡ. Mạnh, hợp con số, câu chốt.'],
  ['wipe', 'Quét ngang', 'Lớp lộ ra từ trái sang phải. Gọn, hợp tiêu đề, dòng chữ.'],
  ['blur', 'Mờ nét dần', 'Lớp từ nhòe sang rõ nét. Mềm, hợp cảnh cảm xúc.'],
];
// motion titles/descriptions come from the registry (Vietnamese), cards from motion-meta.json (shared cards: slug null)
const registry = readFileSync(path.join(studio, 'src/motion/registry.ts'), 'utf8');
const meta = JSON.parse(readFileSync(path.join(studio, 'src/motion-meta.json'), 'utf8')).filter(m => m.slug === null);
const motions = meta.map(({name}) => {
  const m = new RegExp(`^  ${name}: defineMotion\\(.*?title: '([^']*)'(?:, description: '([^']*)')?`, 'm').exec(registry);
  if (!m) { console.error(`Không thấy ${name} trong motion/registry.ts`); process.exit(1); }
  return [name, m[1], m[2] ?? m[1]];
});

// kit components with a sample renderer in studio/src/samples/Sample.tsx (props in KIT_EXAMPLES)
const kit = [
  ['SourceShot', 'Ảnh trích nguồn', 'Ảnh chụp đoạn trích từ nguồn đã lưu, vệt dạ quang chạy qua câu trích, dòng "Nguồn: …" bên dưới. Chỉ dùng khi kịch bản có nhận định trích nguồn này.'],
];

const items = [['transition', transitions], ['anim', anims], ['motion', motions], ['kit', kit]]
  .flatMap(([group, list]) => list.map(([name, title, description]) => ({group, name, title, description, file: `${group}/${name}.mp4`})));
// scene templates: every layout under every video style; the clip shows meta.example with that layout
const readJson = (f) => JSON.parse(readFileSync(f, 'utf8'));
const scenesDir = path.join(studio, 'src/scenes');
const styles = readJson(path.join(studio, 'src/styles/styles.json')).map(s => s.id);
for (const id of readdirSync(scenesDir).filter(d => existsSync(path.join(scenesDir, d, 'meta.json'))).sort()) {
  const m = readJson(path.join(scenesDir, id, 'meta.json'));
  const seconds = Math.min(8, Math.max(3, m.seconds[0] + 1));
  const format = m.formats.includes('doc') ? 'doc' : 'ngang';
  for (const layout of m.layouts) for (const style of styles) {
    const name = `${id}~${layout.id}~${style}`;
    items.push({group: 'scene', name, template: id, layout: layout.id, style, title: `${m.title} · ${layout.title}`, description: m.useWhen,
      file: `scene/${name}.mp4`, props: {group: 'scene', name: id, style, seconds, format, props: {...m.example, layout: layout.id}}});
  }
}
const todo = items.filter(i => !only || only === `${i.group}/${i.name}` || (i.group === 'scene' && only === `scene/${i.template}`));
if (only && !todo.length) { console.error(`Không có mục ${only}`); process.exit(1); }

// a scene clip is stale once its template, the shared helpers or its video style changed after it was rendered
const sourcesOf = (it) => it.group !== 'scene' ? [] : [path.join(scenesDir, it.template, 'index.tsx'), path.join(scenesDir, it.template, 'meta.json'),
  path.join(scenesDir, 'shared.tsx'), path.join(studio, 'src/styles', `${it.style}.ts`)];
const stale = (it, dest) => sourcesOf(it).some((f) => existsSync(f) && statSync(f).mtimeMs > statSync(dest).mtimeMs);

const failed = [];
for (const it of todo) {
  const dest = path.join(out, it.file);
  if (existsSync(dest) && !force && !stale(it, dest)) { console.log(`skip ${it.file}`); continue; }
  mkdirSync(path.dirname(dest), {recursive: true});
  const tmp = dest.replace(/\.mp4$/, '.tmp.mp4');
  console.log(`render ${it.file}`);
  const r = spawnSync('npx', ['remotion', 'render', 'Sample', tmp, `--props=${JSON.stringify(it.props ?? {group: it.group, name: it.name})}`,
    '--scale=0.5', ...(existsSync('/dev/nvidiactl') ? ['--video-bitrate=1500K'] : ['--crf=28']), // studio/remotion.config.ts sets one or the other
    '--muted', '--concurrency=4', '--log=error'], {cwd: studio, stdio: 'inherit'});
  if (r.status === 0 && existsSync(tmp)) renameSync(tmp, dest);
  else { rmSync(tmp, {force: true}); failed.push(`${it.group}/${it.name}`); console.error(`FAIL ${it.group}/${it.name}`); }
}

mkdirSync(out, {recursive: true});
writeFileSync(path.join(out, 'index.json'), JSON.stringify({generatedAt: new Date().toISOString(), items: items.filter(i => existsSync(path.join(out, i.file))).map(({props, ...i}) => i)}, null, 2));
if (failed.length) { console.error(`Render lỗi: ${failed.join(', ')}`); process.exit(1); }
