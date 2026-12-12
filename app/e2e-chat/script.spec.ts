import {readFileSync, rmSync} from 'node:fs';
import path from 'node:path';
import {expect, test} from '@playwright/test';
import {DIRECTIONS_STAGE, WRITING_STAGE, submitScript, writeScript} from '../e2e/scriptFixture.ts';

const ROOT = path.resolve(import.meta.dirname, '../..');
const API = 'http://127.0.0.1:5336/api';
const slug = `e2e-script-${Date.now()}`;
const read = () => JSON.parse(readFileSync(path.join(ROOT, 'projects', slug, 'script.json'), 'utf8'));

test.afterAll(() => rmSync(path.join(ROOT, 'projects', slug), {recursive: true, force: true}));

test('script view: pick a direction, then approve the script', async ({page}) => {
  const r = await fetch(`${API}/projects`, {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({name: slug})});
  expect(r.status).toBe(201);
  expect(read()).toEqual({version: 1, status: 'brief'});

  await page.goto(`/p/${slug}`);
  const view = page.getByRole('region', {name: 'Kịch bản', exact: true});
  await expect(view.getByText('Claude đang viết brief')).toBeVisible();
  const chat = page.locator('#editor-chat'); // the chat docked in the Editor

  writeScript(ROOT, slug, DIRECTIONS_STAGE); // the agent's first stop; the file watcher refreshes the view
  await expect(view.getByText('Chờ bạn chọn hướng')).toBeVisible();
  await expect(view.getByRole('button', {name: 'Duyệt kịch bản'})).toHaveCount(0);
  await chat.getByText('Nâng cao').click(); // the account select sits in this collapsed section
  await expect(chat.getByRole('combobox', {name: 'Tài khoản Claude'})).not.toHaveText(''); // an account is selected; without one the message would stay a draft
  await view.getByRole('button', {name: 'Chọn hướng d1'}).click();
  await expect.poll(() => read().status).toBe('writing');
  expect(read().framework).toBe('pain-solution');
  await expect(chat.getByText(/prompt=Tôi chọn hướng d1: Đăng bài mà vắng khách\?/)).toBeVisible();

  writeScript(ROOT, slug, WRITING_STAGE); // the agent's second stop
  submitScript(ROOT, slug);
  await expect(view.getByText('Chờ bạn duyệt')).toBeVisible();
  await expect(view.getByText('Đăng bài mỗi ngày mà vắng khách?')).toBeVisible();
  await expect(page.getByLabel('Tin nhắn cho Claude')).toBeEnabled(); // the first turn has finished
  await view.getByRole('button', {name: 'Góp ý câu này'}).first().click();
  await expect(page.getByLabel('Tin nhắn cho Claude')).toHaveValue('[kịch bản · câu hook] ');
  await page.getByLabel('Tin nhắn cho Claude').fill('');
  await view.getByRole('button', {name: 'Duyệt kịch bản'}).click();
  await expect.poll(() => read().status).toBe('approved');
  expect(read().approved.by).toBe('app');
  await expect(chat.getByText(/prompt=Tôi duyệt kịch bản\./)).toBeVisible();
  await expect(view.getByText('Đã duyệt')).toBeVisible();
});
