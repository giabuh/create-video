import {expect, test} from '@playwright/test';

test('quota hides expired values and refreshes both windows without sending a message', async ({page}) => {
  let refresh = false;
  await page.route('**/api/chat/accounts/claude/quota*', route => {
    refresh = new URL(route.request().url()).searchParams.get('refresh') === '1';
    const now = Math.floor(Date.now() / 1000);
    return route.fulfill({json: {
      fetchedAt: Date.now(),
      stale: !refresh,
      fiveHour: {used: refresh ? 0 : 95, resetsAt: now + (refresh ? 3600 : -60)},
      week: {used: 40, resetsAt: now + 2 * 86400},
    }});
  });
  await page.goto('/');
  await page.getByRole('button', {name: 'Chat với AI'}).first().click();
  const panel = page.getByRole('region', {name: 'Hạn mức còn lại của claude', exact: true});
  await expect(panel).toContainText('Chờ cập nhật');
  await expect(panel).toContainText('60% · cũ');
  await expect(panel.locator('time')).toHaveCount(1);
  await panel.getByRole('button', {name: 'Làm mới hạn mức'}).click();
  await expect(panel).toContainText('100%');
  await expect(panel).not.toContainText('cũ');
  await expect(panel.locator('time')).toHaveCount(2);
  expect(refresh).toBe(true);
});

test('chat with the fake claude CLI', async ({page}) => {
  await page.goto('/');
  await page.getByRole('button', {name: 'Chat với AI'}).first().click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  const box = page.getByLabel('Tin nhắn cho Claude');
  const send = async (t: string) => {
    await box.fill(t);
    await box.press('Enter');
  };

  const sendButton = dialog.getByRole('button', {name: 'Gửi tin nhắn'});
  await expect(sendButton).toBeDisabled();
  await box.fill('Xin chào');
  await sendButton.click();
  await expect(dialog.getByText('acc=default mode=new sys=yes prompt=Xin chào')).toBeVisible();
  await expect(dialog.getByText('Bash: ls projects')).toHaveCount(0);

  await expect(box).toBeEnabled();
  const limits = dialog.getByRole('region', {name:'Hạn mức còn lại của claude', exact:true});
  await expect(limits).toContainText('68%');
  await expect(limits).toContainText('37%');
  await expect(limits.locator('time')).toHaveCount(2);
  await limits.getByRole('button',{name:'Làm mới hạn mức'}).click();
  await send('lần hai');
  await expect(dialog.getByText('acc=default mode=resume sys=yes prompt=lần hai')).toBeVisible();

  await expect(box).toBeEnabled();
  await send('CHECK_ACCESS');
  await expect(dialog.getByText('Claude access bypassPermissions')).toBeVisible();
  await send('LIMIT');
  await expect(dialog.getByText(/claude hết limit \(reset/)).toBeVisible();
  await expect(dialog.getByText(/Chọn tài khoản khác/)).toBeVisible();

  await expect(box).toBeEnabled();
  await dialog.getByRole('button', {name: 'Nâng cao'}).click();
  await page.getByRole('combobox', {name: 'Tài khoản Claude'}).click();
  await page.getByRole('option', {name: 'claude2'}).click();
  await page.getByRole('button', {name: 'Xong'}).click();
  await send('tiếp');
  await expect(dialog.getByText('acc=.claude-acc2 mode=resume sys=yes prompt=tiếp')).toBeVisible();

  await expect(box).toBeEnabled();
  await send('SLOW');
  await dialog.getByRole('button', {name: 'Dừng'}).click();
  await expect(dialog.getByText('Đã dừng')).toBeVisible();
  await expect(box).toBeEnabled();

  await page.reload();
  await page.getByRole('button', {name: 'Chat với AI'}).first().click();
  await expect(page.getByRole('dialog').getByText('prompt=Xin chào')).toBeVisible();
});

test('codex chat with the fake codex CLI', async ({page}) => {
  await page.goto('/');
  await page.getByRole('button', {name: 'Chat với AI'}).first().click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', {name: 'Phiên mới', exact: true}).click();
  await page.getByRole('menuitem', {name: 'Phiên Codex'}).click();
  const box = page.getByLabel('Tin nhắn cho Codex');
  await expect(box).toBeVisible();
  await expect(dialog.getByRole('button', {name: 'Toàn quyền'})).toBeVisible();
  await box.fill('xin chào codex');
  await box.press('Enter');
  const first = dialog.getByText(/engine=codex mode=new thread=[0-9a-f-]{36} dev=yes prompt=xin chào codex/);
  await expect(first).toBeVisible();
  await expect(dialog.getByText('Bash: ls projects')).toHaveCount(0);
  const limits = dialog.getByRole('region', {name:'Hạn mức còn lại của codex'});
  await expect(limits).toContainText('86%');
  await expect(limits).toContainText('59%');
  await expect(limits.locator('time')).toHaveCount(2);
  const thread = /thread=([0-9a-f-]{36})/.exec(await first.innerText())![1];
  await expect(box).toBeEnabled();
  await box.fill('lần hai');
  await box.press('Enter');
  await expect(dialog.getByText(`engine=codex mode=resume thread=${thread} dev=yes prompt=lần hai`)).toBeVisible();
  await box.fill('CHECK_ACCESS');
  await box.press('Enter');
  await expect(dialog.getByText(/prompt=danger-full-access never/)).toBeVisible();
  const task = dialog.locator('summary').filter({hasText:'Trợ lý con'});
  await expect(task).toHaveCount(1);
  await expect(task).toContainText('editor');
  await expect(task).toContainText('Đã xong');
  await task.click();
  await expect(dialog.getByText('Đã xem cảnh mở đầu')).toBeVisible();
});

test('image attachment and copy', async ({page, context}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/');
  await page.getByRole('button', {name: 'Chat với AI'}).first().click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', {name: 'Phiên mới', exact: true}).click(); // earlier tests leave a codex chat as the newest
  await page.getByRole('menuitem', {name: 'Phiên Claude'}).click();
  const box = page.getByLabel('Tin nhắn cho Claude');

  const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64');
  await expect(box).toBeEditable();
  await dialog.locator('input[type=file]').setInputFiles({name: 'shot.png', mimeType: 'image/png', buffer: PNG});
  await expect(dialog.getByRole('button', {name: 'Bỏ ảnh'})).toBeVisible();
  await box.fill('xem ảnh này');
  await box.press('Enter');
  // the fake echoes the prompt as markdown, so the text and the attachment list are separate elements
  await expect(dialog.getByText(/prompt=xem ảnh này/)).toBeVisible();
  await expect(dialog.getByText('Attached images (open each file to look at it):')).toBeVisible();
  await expect(dialog.getByText(/images\/[0-9a-f-]{36}\/[0-9a-f-]{36}\.png/)).toBeVisible();

  const thumb = dialog.getByRole('img', {name: 'Ảnh đính kèm'});
  await expect(thumb).toBeVisible();
  expect(await thumb.evaluate((el: HTMLImageElement) => el.naturalWidth)).toBeGreaterThan(0);

  await dialog.getByRole('button', {name: 'Sao chép'}).first().click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('xem ảnh này');
});

for (const engine of ['Claude', 'Codex']) {
  test(engine + ' can steer, queue, reconnect, stop and explicitly resume', async ({page}) => {
    await page.goto('/');
    const open = () => page.getByRole('button', {name: 'Chat với AI'}).first().click();
    await open();
    await page.getByRole('button', {name: 'Phiên mới', exact: true}).click();
    await page.getByRole('menuitem', {name: 'Phiên ' + engine, exact: true}).click();
    const box = page.getByLabel('Tin nhắn cho ' + engine);
    await box.fill('SLOW');
    await box.press('Enter');
    await expect(page.getByRole('button', {name: 'Bổ sung ngay'})).toBeVisible();
    await box.fill('Sửa hook');
    await box.press('Enter');
    await expect(page.getByText('Tin bổ sung', {exact: true})).toBeVisible();
    await box.fill('Kế tiếp');
    await box.press('Control+Enter');
    await expect(page.getByRole('button', {name: 'Sửa tin chờ'})).toBeVisible();
    await box.fill('Tin nháp');
    await page.reload();
    await open();
    await expect(box).toHaveValue('Tin nháp');
    await page.getByRole('button', {name: 'Dừng', exact: true}).click();
    await expect(page.getByText('Đã dừng', {exact: true})).toBeVisible();
    await page.getByRole('button', {name: 'Chạy hàng chờ'}).click();
    await expect(page.getByText(/prompt=Kế tiếp/)).toBeVisible();
  });
}

test('mobile approval survives reload, then handoff starts a separate thread', async ({page}) => {
  await page.setViewportSize({width: 375, height: 812});
  await page.goto('/');
  const open = () => page.getByRole('button', {name: 'Chat với AI', exact: true}).first().click();
  await open();
  await page.getByRole('button', {name: 'Phiên mới', exact: true}).click();
  await page.getByRole('menuitem', {name: 'Phiên Claude', exact: true}).click();
  const box = page.getByLabel('Tin nhắn cho Claude');
  await box.fill('PERMIT');
  await box.press('Enter');
  const deny = page.getByRole('button', {name: 'Từ chối'});
  await expect(deny).toBeVisible();
  await page.reload();
  await open();
  await deny.click();
  await expect(page.getByText('Decision deny')).toBeVisible();
  await page.getByRole('button', {name: 'Tùy chọn chat'}).click();
  await page.getByRole('menuitem', {name: 'Bàn giao cho Codex'}).click();
  await expect(page.getByLabel('Tin nhắn cho Codex')).toBeVisible();
  await expect(page.getByText(/Phiên mới dùng trích đoạn/)).toBeVisible();
});
