import { expect, test, type Page } from '@playwright/test';

// Seeded in mock-magento/server.mjs
const CUSTOMER = { email: 'jane@example.com', password: 'Password123' };

function signInForm(page: Page) {
  return page.locator('form').filter({ has: page.getByRole('heading', { name: 'Sign in' }) });
}

test.describe('Customer storefront', () => {
  // Against the mock, every test starts from the same data. A real Magento
  // (MAGENTO_URL) keeps its data; the tests are written to work on both.
  test.beforeEach(async ({ request }) => {
    if (!process.env.MAGENTO_URL) await request.post('http://localhost:9911/__reset');
  });

  test('home page lists products and categories from GraphQL', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Shop the catalog' })).toBeVisible();
    await expect(page.getByRole('link', { name: /Joust Duffle Bag/ })).toBeVisible();
    await expect(page.getByRole('link', { name: /Didi Sport Watch/ })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Gear', exact: true })).toBeVisible();
    await expect(page.getByText('Out of stock').first()).toBeVisible();
  });

  test('category page shows only that category', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('link', { name: 'Gear', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Gear' })).toBeVisible();
    await expect(page.getByRole('link', { name: /Joust Duffle Bag/ })).toBeVisible();
    await expect(page.getByRole('link', { name: /Ryker LumaTech Tee/ })).toHaveCount(0);
  });

  test('search finds a product', async ({ page }) => {
    await page.goto('/');
    await page.getByPlaceholder('Search products').fill('watch');
    await page.getByRole('button', { name: 'Search' }).click();
    await expect(page.getByRole('heading', { name: /Results for/ })).toBeVisible();
    await expect(page.getByText('1 products')).toBeVisible();
    await expect(page.getByRole('link', { name: /Didi Sport Watch/ })).toBeVisible();
  });

  test('product page, add to cart, change quantity and empty the cart', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('link', { name: /Joust Duffle Bag/ }).click();
    await expect(page.getByRole('heading', { name: 'Joust Duffle Bag' })).toBeVisible();
    await expect(page.getByText('SKU 24-MB01')).toBeVisible();

    await page.getByRole('button', { name: 'Add to cart' }).click();
    await expect(page.getByText('Added to cart.')).toBeVisible();

    await page.getByRole('link', { name: 'Cart', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Cart' })).toBeVisible();
    await expect(page.getByText('Joust Duffle Bag')).toBeVisible();
    await expect(page.getByText('Total: $34.00')).toBeVisible();

    await page.getByLabel('Quantity of Joust Duffle Bag').fill('2');
    await page.getByRole('button', { name: 'Update' }).click();
    await expect(page.getByText('Total: $68.00')).toBeVisible();

    await page.getByLabel('Quantity of Joust Duffle Bag').fill('0');
    await page.getByRole('button', { name: 'Update' }).click();
    await expect(page.getByText('Your cart is empty')).toBeVisible();
  });

  test('out-of-stock product cannot be added', async ({ page }) => {
    await page.goto('/products/ryker-lumatech-tee');
    await expect(page.getByRole('heading', { name: 'Ryker LumaTech Tee' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Add to cart' })).toBeDisabled();
  });

  test('wrong password shows an error', async ({ page }) => {
    await page.goto('/account/login');
    const form = signInForm(page);
    await form.getByPlaceholder('Email').fill(CUSTOMER.email);
    await form.getByPlaceholder('Password').fill('wrong-password');
    await form.getByRole('button', { name: 'Sign in' }).click();
    await expect(page.getByText(/account sign-in was incorrect/)).toBeVisible();
  });

  test('customer signs in, sees orders, keeps the guest cart and signs out', async ({ page }) => {
    // Guest adds an item first; it should move into the customer cart on sign-in.
    await page.goto('/products/didi-sport-watch');
    await page.getByRole('button', { name: 'Add to cart' }).click();
    await expect(page.getByText('Added to cart.')).toBeVisible();

    await page.goto('/account');
    await expect(page).toHaveURL(/\/account\/login$/);
    const form = signInForm(page);
    await form.getByPlaceholder('Email').fill(CUSTOMER.email);
    await form.getByPlaceholder('Password').fill(CUSTOMER.password);
    await form.getByRole('button', { name: 'Sign in' }).click();

    await expect(page.getByRole('heading', { name: 'Hello, Jane' })).toBeVisible();
    await expect(page.getByRole('cell', { name: /^#\d+$/ }).first()).toBeVisible();

    await page.getByRole('link', { name: 'Cart', exact: true }).click();
    await expect(page.getByText('Didi Sport Watch')).toBeVisible();

    await page.getByRole('link', { name: 'Account' }).click();
    await page.getByRole('button', { name: 'Sign out' }).click();
    await expect(page.getByRole('heading', { name: 'Shop the catalog' })).toBeVisible();
  });

  test('new customer can register', async ({ page }) => {
    await page.goto('/account/login');
    const form = page.locator('form').filter({ has: page.getByRole('heading', { name: 'Create an account' }) });
    await form.getByPlaceholder('First name').fill('Arun');
    await form.getByPlaceholder('Last name').fill('Kumar');
    await form.getByPlaceholder('Email').fill(`arun.${Date.now()}@example.com`);
    await form.getByPlaceholder('Password').fill('Password123');
    await form.getByRole('button', { name: 'Create account' }).click();
    await expect(page.getByRole('heading', { name: 'Hello, Arun' })).toBeVisible();
    await expect(page.getByText('No orders yet.')).toBeVisible();
  });
});
