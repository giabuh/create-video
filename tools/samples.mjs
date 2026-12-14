#!/usr/bin/env node
// Effects gallery clips: node tools/samples.mjs [--force] [--only transition/cube]  (make samples)
// Renders studio composition "Sample" per item into samples/<group>/<name>.mp4 and writes samples/index.json.
import {spawnSync} from 'node:child_process';
import {existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync} from 'node:fs';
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
const todo = items.filter(i => !only || only === `${i.group}/${i.name}`);
if (only && !todo.length) { console.error(`Không có mục ${only}`); process.exit(1); }

const failed = [];
for (const it of todo) {
  const dest = path.join(out, it.file);
  if (existsSync(dest) && !force) { console.log(`skip ${it.file}`); continue; }
  mkdirSync(path.dirname(dest), {recursive: true});
  const tmp = dest.replace(/\.mp4$/, '.tmp.mp4');
  console.log(`render ${it.file}`);
  const r = spawnSync('npx', ['remotion', 'render', 'Sample', tmp, `--props=${JSON.stringify({group: it.group, name: it.name})}`,
    '--scale=0.5', ...(existsSync('/dev/nvidiactl') ? ['--video-bitrate=1500K'] : ['--crf=28']), // studio/remotion.config.ts sets one or the other
    '--muted', '--concurrency=4', '--log=error'], {cwd: studio, stdio: 'inherit'});
  if (r.status === 0 && existsSync(tmp)) renameSync(tmp, dest);
  else { rmSync(tmp, {force: true}); failed.push(`${it.group}/${it.name}`); console.error(`FAIL ${it.group}/${it.name}`); }
}

mkdirSync(out, {recursive: true});
writeFileSync(path.join(out, 'index.json'), JSON.stringify({generatedAt: new Date().toISOString(), items: items.filter(i => existsSync(path.join(out, i.file)))}, null, 2));
if (failed.length) { console.error(`Render lỗi: ${failed.join(', ')}`); process.exit(1); }
