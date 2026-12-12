import {execFileSync} from 'node:child_process';
import {writeFileSync} from 'node:fs';
import path from 'node:path';

const TOOL = path.resolve(import.meta.dirname, '../../tools/script.py');
const BRIEF = {audience: 'người bán hàng mới', need: 'đăng bài mà vắng khách', promise: 'biết chạy quảng cáo', proof: [], action: 'nhắn tin cho trung tâm', targetSeconds: 25, format: '1080x1920'};
const DIRECTIONS = [
  {id: 'd1', framework: 'pain-solution', hook: 'Đăng bài mà vắng khách?', premise: 'Vì sao bài không tới người mua và cách sửa', why: 'nỗi đau rõ'},
  {id: 'd2', framework: 'announce', hook: 'Khai giảng lớp quảng cáo', premise: 'Tin lớp mới', why: 'ngắn gọn'},
];
const BEATS = ([
  ['hook', 'Đăng bài mỗi ngày mà vắng khách?'],
  ['pain', 'Bạn chăm đăng bài bán hàng nhưng chẳng thấy ai nhắn tin hỏi.'],
  ['reason', 'Vì bài viết chỉ tới bạn bè quen, người cần mua không thấy.'],
  ['solution', 'Muốn bài tới đúng người cần mua, bạn cần biết chạy quảng cáo.'],
  ['proof', 'Ở lớp, bạn thực hành ngay trên sản phẩm của chính mình.'],
  ['cta', 'Nhắn tin cho trung tâm ngay hôm nay để biết lịch khai giảng.'],
] as const).map(([role, text]) => ({id: role, role, text}));

/** What the agent writes at the first stop. */
export const DIRECTIONS_STAGE = {version: 1, kind: 'ad', form: 'short', status: 'directions', brief: BRIEF, directions: DIRECTIONS};
/** What the agent writes before submitting (no numbers: nothing depends on facts.md). */
export const WRITING_STAGE = {
  version: 1, kind: 'ad', form: 'short', status: 'writing', brief: BRIEF, directions: DIRECTIONS, chosen: 'd1', framework: 'pain-solution',
  throughline: 'Một bài đăng đi xuyên suốt video', beats: BEATS,
};

const dir = (root: string, slug: string) => path.join(root, 'projects', slug);
const run = (root: string, slug: string, cmd: string, ...args: string[]) => execFileSync('python3', [TOOL, cmd, dir(root, slug), ...args], {stdio: 'pipe'});

export function writeScript(root: string, slug: string, script: unknown): void {
  writeFileSync(path.join(dir(root, slug), 'script.json'), JSON.stringify(script, null, 2) + '\n');
}
/** The agent's part after writing: record the review, hand the script to the owner (status review). */
export function submitScript(root: string, slug: string): void {
  run(root, slug, 'reviewed', '--by', 'e2e', '--fixed', '0');
  run(root, slug, 'submit');
}
/** A project whose script went through the real commands up to approved, so voice jobs pass the gate. */
export function approveScript(root: string, slug: string): void {
  writeScript(root, slug, WRITING_STAGE);
  submitScript(root, slug);
  run(root, slug, 'approve');
}
