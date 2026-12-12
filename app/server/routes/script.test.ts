import {execFileSync} from 'node:child_process';
import {readFile, writeFile} from 'node:fs/promises';
import path from 'node:path';
import {describe, expect, it} from 'vitest';
import {makeTestRoot} from '../testRoot.ts';
import {setup} from './testApp.ts';

const BRIEF = {audience: 'a', need: 'n', promise: 'p', proof: [], action: 'x', targetSeconds: 25, format: '1080x1920'};
const DIRECTIONS = [
  {id: 'd1', framework: 'pain-solution', hook: 'Đăng bài mà vắng khách?', premise: 'p1'},
  {id: 'd2', framework: 'announce', hook: 'Khai giảng lớp mới', premise: 'p2'},
];
const BEATS = [
  {id: 'hook', role: 'hook', text: 'Đăng bài mỗi ngày mà vắng khách?'},
  {id: 'cta', role: 'cta', text: 'Nhắn tin cho trung tâm ngay hôm nay.'},
];
const HEAD = {version: 1, kind: 'ad', form: 'short', brief: BRIEF};
const file = (root: string, slug = 'p1') => path.join(root, 'projects', slug, 'script.json');
const put = (root: string, s: unknown) => writeFile(file(root), JSON.stringify(s));
const get = async (root: string, slug = 'p1') => JSON.parse(await readFile(file(root, slug), 'utf8'));
// the agent's own commands (reviewed, submit) run through the real CLI
const TOOL = path.resolve(import.meta.dirname, '../../../tools/script.py');
const cli = (root: string, cmd: string, ...args: string[]) => execFileSync('python3', [TOOL, cmd, path.join(root, 'projects', 'p1'), ...args], {stdio: 'pipe'});

describe('script routes', () => {
  it('a project without script.json has no script; a broken file is reported', async () => {
    const root = await makeTestRoot();
    const {req} = setup();
    const none = await (await req('/api/projects/p1/script')).json();
    expect(none).toMatchObject({script: null, check: null, rev: null, broken: null});
    expect(none.titles.roles.hook).toBe('Mở đầu');
    await writeFile(file(root), '{bad');
    const bad = await (await req('/api/projects/p1/script')).json();
    expect(bad.script).toBeNull();
    expect(bad.broken).toContain('không đọc được');
    expect((await req('/api/projects/nope/script')).status).toBe(404);
  });

  it('creating a project writes a brief-stage script.json', async () => {
    const root = await makeTestRoot();
    const {req} = setup();
    expect((await req('/api/projects', {method: 'POST', json: {name: 'Video mới'}})).status).toBe(201);
    expect(await get(root, 'video-moi')).toEqual({version: 1, status: 'brief'});
    const p = await (await req('/api/projects/video-moi/script')).json();
    expect(p.script.status).toBe('brief');
    expect(p.check.errors).toEqual([]);
  });

  it('choose: a stale rev is a 409 and changes nothing; the right rev moves to writing', async () => {
    const root = await makeTestRoot();
    const {req} = setup();
    await put(root, {...HEAD, status: 'directions', directions: DIRECTIONS});
    const p = await (await req('/api/projects/p1/script')).json();
    expect(p.titles.frameworks['pain-solution']).toBe('Nỗi đau → giải pháp');
    const stale = await req('/api/projects/p1/script/choose', {method: 'POST', json: {id: 'd1', rev: 'a'.repeat(64)}});
    expect(stale.status).toBe(409);
    expect((await stale.json()).error).toBe('Kịch bản vừa thay đổi, hãy xem lại.');
    expect((await get(root)).status).toBe('directions');
    const ok = await req('/api/projects/p1/script/choose', {method: 'POST', json: {id: 'd1', rev: p.rev}});
    expect(ok.status).toBe(200);
    expect((await ok.json()).script).toMatchObject({status: 'writing', chosen: 'd1', framework: 'pain-solution'});
    expect((await req('/api/projects/p1/script/choose', {method: 'POST', json: {id: '--rev', rev: p.rev}})).status).toBe(400);
  });

  it('approve: only a submitted script, recorded as approved by the app', async () => {
    const root = await makeTestRoot();
    const {req} = setup();
    const WRITING = {...HEAD, status: 'writing', directions: [], framework: 'free', throughline: 't', beats: BEATS};
    const approve = async () => {
      const p = await (await req('/api/projects/p1/script')).json();
      return req('/api/projects/p1/script/approve', {method: 'POST', json: {rev: p.rev}});
    };
    await put(root, WRITING);
    const early = await approve();
    expect(early.status).toBe(400);
    expect((await early.json()).error).toContain('review');
    await put(root, {...WRITING, status: 'review'}); // status written by hand: no review record for this content
    const byHand = await approve();
    expect(byHand.status).toBe(400);
    expect((await byHand.json()).error).toContain('thay đổi sau khi nộp');
    await put(root, WRITING);
    cli(root, 'reviewed', '--by', 'test', '--fixed', '0');
    cli(root, 'submit');
    const ok = await approve();
    expect(ok.status).toBe(200);
    const body = await ok.json();
    expect(body.script.status).toBe('approved');
    expect(body.check.approved).toBe(true);
    expect((await get(root)).approved.by).toBe('app');
    expect((await req('/api/projects/p1/script/approve', {method: 'POST', json: {}})).status).toBe(400);
  });
});
