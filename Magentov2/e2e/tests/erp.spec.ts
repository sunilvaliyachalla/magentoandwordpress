import { expect, test, type Page } from '@playwright/test';

// Seeded in mock-magento/server.mjs
const ADMIN = { username: 'admin', password: 'Admin123!' };

async function signIn(page: Page) {
  await page.goto('/login');
  await page.getByLabel('Username').fill(ADMIN.username);
  await page.getByLabel('Password').fill(ADMIN.password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByText('Magentov2 ERP').first()).toBeVisible();
  await expect(page.getByRole('menuitem', { name: 'Dashboard' })).toBeVisible();
}

function menu(page: Page, name: string) {
  return page.getByRole('menuitem', { name });
}

test.describe('ERP admin portal', () => {
  // Every test starts from the same mock Magento data.
  test.beforeEach(async ({ request }) => {
    await request.post('http://localhost:9911/__reset');
  });

  test('sends visitors to the login page and rejects a wrong password', async ({ page }) => {
    await page.goto('/orders');
    await expect(page).toHaveURL(/\/login$/);
    await page.getByLabel('Username').fill(ADMIN.username);
    await page.getByLabel('Password').fill('not-the-password');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page.getByText(/account sign-in was incorrect/)).toBeVisible();
  });

  test('dashboard shows totals from Magento REST', async ({ page }) => {
    await signIn(page);
    const card = (title: string) => page.locator('.ant-statistic').filter({ hasText: title });
    await expect(card('Products')).toContainText('3');
    await expect(card('Customers')).toContainText(/\d/);
    await expect(card('Orders to fulfil')).toContainText(/\d/);
  });

  test('products: search, edit price and queue a bulk update', async ({ page }) => {
    await signIn(page);
    await menu(page, 'Products').click();
    await expect(page.getByRole('cell', { name: '24-MB01' })).toBeVisible();

    await page.getByPlaceholder('Name or SKU').fill('watch');
    await page.getByPlaceholder('Name or SKU').press('Enter');
    await expect(page.getByRole('cell', { name: 'Didi Sport Watch' })).toBeVisible();
    await expect(page.getByRole('cell', { name: '24-MB01' })).toHaveCount(0);

    await page.getByRole('row', { name: /Didi Sport Watch/ }).getByRole('button', { name: 'Edit' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Price').fill('89.5');
    await dialog.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByText('Product saved')).toBeVisible();
    await expect(page.getByRole('cell', { name: '89.50' })).toBeVisible();

    await page.getByRole('button', { name: 'Bulk update (JSON)' }).click();
    await page.getByRole('button', { name: 'Queue update' }).click();
    await expect(page.getByText(/Queued 2 updates/)).toBeVisible();
  });

  test('inventory: change stock for a source item', async ({ page }) => {
    await signIn(page);
    await menu(page, 'Inventory').click();
    const row = page.getByRole('row', { name: /MS09/ });
    await expect(row.getByText('Out of stock')).toBeVisible();
    const qty = row.getByRole('spinbutton');
    await qty.fill('25');
    await qty.press('Enter');
    await expect(page.getByText('Stock updated')).toBeVisible();
    await expect(row.getByText('In stock')).toBeVisible();
  });

  test('orders: filter and ship an order', async ({ page }) => {
    await signIn(page);
    await menu(page, 'Orders').click();
    await expect(page.getByRole('cell', { name: '#000000101' })).toBeVisible();
    await expect(page.getByRole('cell', { name: '#000000102' })).toBeVisible();

    const row = page.getByRole('row', { name: /#000000101/ });
    await row.getByRole('button', { name: 'ship' }).click();
    await page.getByRole('button', { name: 'OK' }).click();
    await expect(page.getByText('Order ship done')).toBeVisible();
    await expect(row.getByText('Complete')).toBeVisible();
  });

  test('customers: search by email', async ({ page }) => {
    await signIn(page);
    await menu(page, 'Customers').click();
    await page.getByPlaceholder('Email').fill('jane');
    await page.getByPlaceholder('Email').press('Enter');
    await expect(page.getByRole('cell', { name: 'jane@example.com' })).toBeVisible();
    await expect(page.getByRole('cell', { name: 'Jane Doe' })).toBeVisible();
  });

  test('sign out ends the session', async ({ page }) => {
    await signIn(page);
    await page.getByRole('button', { name: 'Sign out' }).click();
    await expect(page).toHaveURL(/\/login$/);
    await page.goto('/products');
    await expect(page).toHaveURL(/\/login$/);
  });
});
