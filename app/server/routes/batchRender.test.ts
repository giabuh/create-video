import {createHash} from 'node:crypto';
import {mkdir, rm, utimes, writeFile} from 'node:fs/promises';
import path from 'node:path';
import {afterEach, beforeEach, expect, it, vi} from 'vitest';
import {approveScript} from '../../e2e/scriptFixture.ts';
import {makeTestRoot} from '../testRoot.ts';
import {workflow} from '../workflow.ts';
import {setup, settle} from './testApp.ts';

let root: string, project: string;
const url = '/api/projects/p1/render';
const hash = (value: unknown) => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const save = (file: string, value: unknown) => writeFile(path.join(project, file), JSON.stringify(value));
beforeEach(async () => {
  root = await makeTestRoot();
  vi.stubEnv('REEL_CHAT_DIR', path.join(root, 'chats'));
  project = path.join(root, 'projects/p1');
  approveScript(root, 'p1');
});
afterEach(async () => {
  vi.unstubAllEnvs();
  await rm(root, {recursive: true, force: true});
});

async function draft() {
  const {revision} = await workflow(project);
  const props = {scenes: []}, propsHash = hash(props);
  await save('timings.json', {revision, propsHash, scenes: {}});
  await save('render-props.json', props);
  const reviewedRevision = hash([revision, propsHash]);
  await save('audit.json', {revision: reviewedRevision, errors: []});
  return reviewedRevision;
}

it('does not offer an old review sheet for a newer audit-only run', async () => {
  const {req} = setup();
  const results = async () => (await req('/api/projects/p1/chat-results')).json();
  await draft();
  await mkdir(path.join(project, 'preview'));
  await save('preview/reel-review-001.jpg', 'image');
  const manifest = path.join(project, 'preview/.reel-review.json');
  await save('preview/.reel-review.json', {});
  expect((await results()).reviewReady).toBe(true);
  await utimes(manifest, new Date(1000), new Date(1000));
  expect((await results()).reviewReady).toBe(false);
});

it('accepts only the reviewed revision with current checks and no outstanding decisions', async () => {
  const {req, jobs} = setup();
  const post = (reviewedRevision: string) => req(url, {method: 'POST', json: {reviewedRevision}});
  expect((await post('a'.repeat(64))).status).toBe(409);
  const revision = await draft();
  expect((await post('b'.repeat(64))).status).toBe(409);
  await save('workspace.json', {paused: true});
  expect((await post(revision)).status).toBe(409);
  await save('workspace.json', {});
  await save('audit.json', {revision, errors: [{rule: 'layout'}]});
  expect((await post(revision)).status).toBe(409);
  expect(jobs.list()).toEqual([]);
});

it('refuses a newer draft even when it passed all checks while waiting in the render lane', async () => {
  const {req, jobs} = setup();
  let release!: () => void;
  jobs.enqueue({kind: 'render', lane: 'render', project: 'other', cancellable: false, label: 'other',
    run: () => new Promise<void>(resolve => { release = resolve; })});
  const reviewedRevision = await draft();
  const start = () => req(url, {method: 'POST', json: {reviewedRevision}});
  const result = await start();
  expect(result.status).toBe(202);
  expect((await start()).status).toBe(409);
  await save('storyboard.json', {scenes: [{id: 's1', duration: 4}]});
  expect(await draft()).not.toBe(reviewedRevision);
  release();
  const job = await settle(jobs, (await result.json()).id);
  expect(job.state).toBe('failed');
  expect(job.error).toMatch(/đã thay đổi/);
});
