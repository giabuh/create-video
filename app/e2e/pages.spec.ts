import {expect, test} from '@playwright/test';

test('save two Facebook Pages, reopen and rename one independently', async ({page, request}) => {
  const brandName = `e2e-pages-${Date.now()}`;
  const response = await request.post('/api/brands', {data: {name: brandName}});
  expect(response.status()).toBe(201);
  const {id} = await response.json();
  try {
    const reopen = async () => {
      await page.goto('/settings');
      await page.getByRole('button', {name: brandName}).click();
    };
    await reopen();
    const dialog = page.getByRole('dialog');
    const save = async (name: string) => {
      await dialog.getByLabel('Tên Page').fill(name);
      await dialog.getByRole('button', {name: 'Lưu Page'}).click();
      await expect(dialog).toBeHidden();
    };
    const add = page.getByRole('button', {name: 'Thêm Page'});
    await add.click();
    await expect(dialog.getByRole('button', {name: 'Lưu Page'})).toBeDisabled();
    await dialog.getByLabel('Đối tượng').fill('Sinh viên');
    await dialog.getByLabel('Số điện thoại').fill('0123');
    await dialog.getByLabel('Phong cách').fill('Trẻ trung');
    await save('Hà Nội');
    await add.click();
    await save('Miền Nam');
    await reopen();
    await page.getByRole('button', {name: 'Sửa Page Hà Nội'}).click();
    await expect(dialog.getByLabel('Đối tượng')).toHaveValue('Sinh viên');
    await expect(dialog.getByLabel('Số điện thoại')).toHaveValue('0123');
    await expect(dialog.getByLabel('Phong cách')).toHaveValue('Trẻ trung');
    await save('Miền Bắc');
    await page.setViewportSize({width: 390, height: 844});
    await reopen();
    await expect(page.getByRole('button', {name: 'Sửa Page Miền Bắc'})).toBeVisible();
    const south = page.getByRole('button', {name: 'Sửa Page Miền Nam'});
    await south.press('Enter');
    await expect(dialog.getByLabel('Số điện thoại')).toHaveValue('');
    await expect(dialog.getByLabel('Đối tượng')).toHaveValue('');
    await page.keyboard.press('Escape');
    await expect(south).toBeFocused();
  } finally {
    expect((await request.delete(`/api/brands/${id}`)).ok()).toBe(true);
  }
});
