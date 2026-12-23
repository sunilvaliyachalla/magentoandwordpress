import { expect, request as pwRequest, test, type APIRequestContext } from '@playwright/test';
import { buildSearchCriteria } from '../../packages/shared-utils/src/index';
import {
  CART_QUERY,
  CATEGORIES_QUERY,
  CUSTOMER_CART_QUERY,
  CUSTOMER_QUERY,
  PRODUCT_BY_URL_KEY_QUERY,
  PRODUCTS_QUERY,
} from '../../apps/storefront/lib/graphql/queries';
import {
  ADD_PRODUCTS_TO_CART,
  CREATE_CUSTOMER,
  CREATE_EMPTY_CART,
  GENERATE_CUSTOMER_TOKEN,
  MERGE_CARTS,
  REMOVE_ITEM_FROM_CART,
  REVOKE_CUSTOMER_TOKEN,
  UPDATE_CART_ITEMS,
} from '../../apps/storefront/lib/graphql/mutations';

/*
 * Real-backend checks: the storefront's own GraphQL documents, the rendered
 * storefront pages and every ERP BFF endpoint, against a real Magento.
 * Data comes from real-magento/seed.mjs.
 */
const MAGENTO = (process.env.MAGENTO_URL ?? 'http://localhost:8080').replace(/\/$/, '');
const ADMIN = { username: process.env.MAGENTO_ADMIN_USER ?? 'admin', password: process.env.MAGENTO_ADMIN_PASSWORD ?? '' };
const CUSTOMER = { email: 'jane@example.com', password: 'Password123' };
const STOREFRONT = 'http://localhost:3400';
const BFF = 'http://localhost:4500';

test.skip(!ADMIN.password, 'Set MAGENTO_ADMIN_PASSWORD to run the real-backend checks');

type Gql = Record<string, any>;

/**
 * GraphQL over plain fetch, with no cookie jar, exactly like the storefront's
 * server-side calls (Playwright's request context would carry Magento's session cookie).
 */
async function gql(
  _api: APIRequestContext,
  query: string,
  variables: Record<string, unknown> = {},
  opts: { token?: string; get?: boolean } = {},
): Promise<{ data?: Gql; errors?: { message: string }[] }> {
  const headers: Record<string, string> = { Store: 'default' };
  if (opts.token) headers.Authorization = `Bearer ${opts.token}`;
  let res: Response;
  if (opts.get) {
    const url = new URL(`${MAGENTO}/graphql`);
    url.searchParams.set('query', query.replace(/\s+/g, ' ').trim());
    url.searchParams.set('variables', JSON.stringify(variables));
    res = await fetch(url, { headers });
  } else {
    res = await fetch(`${MAGENTO}/graphql`, {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify({ query, variables }),
    });
  }
  // Magento answers authentication errors with HTTP 401 and a normal GraphQL error body.
  expect([200, 401], `HTTP status for GraphQL`).toContain(res.status);
  return res.json();
}

async function ok(api: APIRequestContext, query: string, variables: Record<string, unknown> = {}, opts = {}) {
  const body = await gql(api, query, variables, opts);
  expect(body.errors, JSON.stringify(body.errors)).toBeUndefined();
  return body.data as Gql;
}

/* ------------------------------------------------------------------ */

test.describe('Storefront GraphQL documents on real Magento', () => {
  test('catalog: listing (GET), search, product page and categories', async ({ request }) => {
    const list = await ok(request, PRODUCTS_QUERY, { filter: { price: { from: '0' } }, pageSize: 12 }, { get: true });
    const names = list.products.items.map((p: Gql) => p.name);
    expect(names).toEqual(expect.arrayContaining(['Joust Duffle Bag', 'Didi Sport Watch']));

    const search = await ok(request, PRODUCTS_QUERY, { search: 'watch' }, { get: true });
    expect(search.products.items.map((p: Gql) => p.sku)).toContain('24-WG02');

    const product = await ok(request, PRODUCT_BY_URL_KEY_QUERY, { urlKey: 'joust-duffle-bag' }, { get: true });
    const joust = product.products.items[0];
    expect(joust.sku).toBe('24-MB01');
    expect(joust.price_range.minimum_price.final_price.value).toBe(34);
    expect(joust.stock_status).toBe('IN_STOCK');

    const cats = await ok(request, CATEGORIES_QUERY, {}, { get: true });
    expect(cats.categories.items.map((c: Gql) => c.name)).toEqual(expect.arrayContaining(['Gear', 'Men']));
  });

  test('guest cart: create, add, update quantity, remove', async ({ request }) => {
    const { createEmptyCart: cartId } = await ok(request, CREATE_EMPTY_CART);
    const added = await ok(request, ADD_PRODUCTS_TO_CART, { cartId, items: [{ sku: '24-MB01', quantity: 1 }] });
    expect(added.addProductsToCart.user_errors).toEqual([]);
    const cart = added.addProductsToCart.cart;
    expect(cart.total_quantity).toBe(1);
    expect(cart.prices.grand_total.value).toBe(34);

    const uid = cart.items[0].uid;
    const updated = await ok(request, UPDATE_CART_ITEMS, { cartId, uid, quantity: 2 });
    expect(updated.updateCartItems.cart.prices.grand_total.value).toBe(68);

    const removed = await ok(request, REMOVE_ITEM_FROM_CART, { cartId, uid });
    expect(removed.removeItemFromCart.cart.items).toEqual([]);

    const again = await ok(request, CART_QUERY, { cartId });
    expect(again.cart.total_quantity).toBe(0);
  });

  test('out-of-stock product cannot be added', async ({ request }) => {
    const { createEmptyCart: cartId } = await ok(request, CREATE_EMPTY_CART);
    const body = await gql(request, ADD_PRODUCTS_TO_CART, { cartId, items: [{ sku: 'MS09', quantity: 1 }] });
    const userErrors = body.data?.addProductsToCart?.user_errors ?? [];
    expect(body.errors?.length || userErrors.length).toBeGreaterThan(0);
  });

  test('customer: wrong password, sign in, orders, guest cart merge, sign out', async ({ request }) => {
    const wrong = await gql(request, GENERATE_CUSTOMER_TOKEN, { email: CUSTOMER.email, password: 'nope-nope' });
    expect(wrong.errors?.[0]?.message).toMatch(/sign-in was incorrect/);

    const { generateCustomerToken } = await ok(request, GENERATE_CUSTOMER_TOKEN, CUSTOMER);
    const token = generateCustomerToken.token as string;

    const me = await ok(request, CUSTOMER_QUERY, {}, { token });
    expect(me.customer.firstname).toBe('Jane');
    expect(me.customer.orders.items.length).toBeGreaterThan(0);

    // Guest adds a watch, then signs in: the storefront merges the guest cart.
    const { createEmptyCart: guestCart } = await ok(request, CREATE_EMPTY_CART);
    await ok(request, ADD_PRODUCTS_TO_CART, { cartId: guestCart, items: [{ sku: '24-WG02', quantity: 1 }] });
    const { customerCart } = await ok(request, CUSTOMER_CART_QUERY, {}, { token });
    await ok(request, MERGE_CARTS, { source: guestCart, destination: customerCart.id }, { token });
    const merged = await ok(request, CART_QUERY, { cartId: customerCart.id }, { token });
    const watch = merged.cart.items.find((i: Gql) => i.product.sku === '24-WG02');
    expect(watch).toBeTruthy();

    // Leave the customer cart empty for the next run.
    for (const item of merged.cart.items) {
      await ok(request, REMOVE_ITEM_FROM_CART, { cartId: customerCart.id, uid: item.uid }, { token });
    }
    const revoked = await ok(request, REVOKE_CUSTOMER_TOKEN, {}, { token });
    expect(revoked.revokeCustomerToken.result).toBe(true);
  });

  test('new customer can register', async ({ request }) => {
    const email = `arun.${Date.now()}@example.com`;
    const created = await ok(request, CREATE_CUSTOMER, {
      input: { firstname: 'Arun', lastname: 'Kumar', email, password: 'Password123' },
    });
    expect(created.createCustomerV2.customer.email).toBe(email);
  });
});

/* ------------------------------------------------------------------ */

test.describe('Storefront pages rendered by Next.js from real Magento', () => {
  test('home, category, search and product pages', async ({ request }) => {
    const home = await (await request.get(`${STOREFRONT}/`)).text();
    expect(home).toContain('Joust Duffle Bag');
    expect(home).toContain('Gear');
    expect(home).not.toContain('backend isn');

    const cats = await ok(request, CATEGORIES_QUERY, {}, { get: true });
    const gear = cats.categories.items.find((c: Gql) => c.name === 'Gear');
    const category = await (await request.get(`${STOREFRONT}/category/${encodeURIComponent(gear.uid)}`)).text();
    expect(category).toContain('Didi Sport Watch');

    const search = await (await request.get(`${STOREFRONT}/search?q=watch`)).text();
    expect(search).toContain('Didi Sport Watch');

    const pdp = await request.get(`${STOREFRONT}/products/joust-duffle-bag`);
    expect(pdp.status()).toBe(200);
    const pdpHtml = await pdp.text();
    expect(pdpHtml).toContain('24-MB01');
    expect(pdpHtml).toContain('Add to cart');

    const missing = await request.get(`${STOREFRONT}/products/does-not-exist`);
    expect(missing.status()).toBe(404);
  });
});

/* ------------------------------------------------------------------ */

test.describe.serial('ERP BFF on real Magento REST', () => {
  let bff: APIRequestContext;

  test.beforeAll(async () => {
    bff = await pwRequest.newContext({ baseURL: BFF, extraHTTPHeaders: { 'X-Requested-With': 'magentov2-erp' } });
  });
  test.afterAll(async () => {
    await bff.dispose();
  });

  test('rejects a wrong password and signs in with the real admin', async () => {
    const wrong = await bff.post('/bff/auth/login', { data: { username: ADMIN.username, password: 'wrong-password-1' } });
    expect(wrong.status()).toBe(401);

    const login = await bff.post('/bff/auth/login', { data: ADMIN });
    expect(login.status(), await login.text()).toBe(200);
    const me = await bff.get('/bff/auth/me');
    expect((await me.json()).username).toBe(ADMIN.username);
  });

  test('products: list, search and edit price', async () => {
    const all = await bff.get(`/bff/api/products?${buildSearchCriteria({ pageSize: 50 })}`);
    expect(all.status()).toBe(200);
    expect((await all.json()).total_count).toBeGreaterThanOrEqual(3);

    const found = await bff.get(
      `/bff/api/products?${buildSearchCriteria({ filterGroups: [[{ field: 'name', value: '%watch%', conditionType: 'like' }]] })}`,
    );
    expect((await found.json()).items.map((p: Gql) => p.sku)).toContain('24-WG02');

    const saved = await bff.put('/bff/api/products/24-WG02', { data: { product: { sku: '24-WG02', price: 89.5 } } });
    expect(saved.status(), await saved.text()).toBe(200);
    expect((await saved.json()).price).toBe(89.5);

    const reread = await bff.get('/bff/api/products/24-WG02');
    expect((await reread.json()).price).toBe(89.5);

    await bff.put('/bff/api/products/24-WG02', { data: { product: { sku: '24-WG02', price: 92 } } });
  });

  test('inventory: read and update MSI source items', async () => {
    const criteria = buildSearchCriteria({ filterGroups: [[{ field: 'sku', value: 'MS09' }]] });
    const before = await bff.get(`/bff/api/inventory/source-items?${criteria}`);
    expect(before.status(), await before.text()).toBe(200);
    const item = (await before.json()).items[0];
    expect(item.quantity).toBe(0);

    const save = await bff.post('/bff/api/inventory/source-items', {
      data: { sourceItems: [{ sku: 'MS09', source_code: item.source_code, quantity: 25, status: 1 }] },
    });
    expect(save.status(), await save.text()).toBe(200);
    const after = await bff.get(`/bff/api/inventory/source-items?${criteria}`);
    expect((await after.json()).items[0].quantity).toBe(25);

    await bff.post('/bff/api/inventory/source-items', {
      data: { sourceItems: [{ sku: 'MS09', source_code: item.source_code, quantity: 0, status: 0 }] },
    });
  });

  test('orders: a storefront order can be invoiced and shipped from the ERP', async ({ request }) => {
    // Place a fresh order through the storefront GraphQL checkout.
    const { generateCustomerToken } = await ok(request, GENERATE_CUSTOMER_TOKEN, CUSTOMER);
    const token = generateCustomerToken.token;
    const { customerCart } = await ok(request, CUSTOMER_CART_QUERY, {}, { token });
    const cartId = customerCart.id;
    await ok(request, ADD_PRODUCTS_TO_CART, { cartId, items: [{ sku: '24-MB01', quantity: 1 }] }, { token });
    const address = {
      firstname: 'Jane', lastname: 'Doe', street: ['1 Main Street'], city: 'Austin', region: 'TX',
      postcode: '73301', country_code: 'US', telephone: '5125550100',
    };
    await ok(request, `mutation($c: String!, $a: CartAddressInput!) { setShippingAddressesOnCart(input: { cart_id: $c, shipping_addresses: [{ address: $a }] }) { cart { id } } }`, { c: cartId, a: address }, { token });
    await ok(request, `mutation($c: String!, $a: CartAddressInput!) { setBillingAddressOnCart(input: { cart_id: $c, billing_address: { address: $a } }) { cart { id } } }`, { c: cartId, a: address }, { token });
    await ok(request, `mutation($c: String!) { setShippingMethodsOnCart(input: { cart_id: $c, shipping_methods: [{ carrier_code: "flatrate", method_code: "flatrate" }] }) { cart { id } } }`, { c: cartId }, { token });
    await ok(request, `mutation($c: String!) { setPaymentMethodOnCart(input: { cart_id: $c, payment_method: { code: "checkmo" } }) { cart { id } } }`, { c: cartId }, { token });
    const placed = await ok(request, `mutation($c: String!) { placeOrder(input: { cart_id: $c }) { orderV2 { number } } }`, { c: cartId }, { token });
    const number = placed.placeOrder.orderV2.number as string;

    const list = await bff.get(
      `/bff/api/orders?${buildSearchCriteria({ filterGroups: [[{ field: 'increment_id', value: number }]] })}`,
    );
    expect(list.status()).toBe(200);
    const order = (await list.json()).items[0];
    expect(order.customer_email).toBe(CUSTOMER.email);
    expect(order.state).toBe('new');

    const invoice = await bff.post(`/bff/api/order/${order.entity_id}/invoice`, { data: { capture: true, notify: false } });
    expect(invoice.status(), await invoice.text()).toBe(200);
    const ship = await bff.post(`/bff/api/order/${order.entity_id}/ship`, { data: { notify: false } });
    expect(ship.status(), await ship.text()).toBe(200);

    const after = await bff.get(`/bff/api/orders/${order.entity_id}`);
    expect((await after.json()).state).toBe('complete');
  });

  test('customers: search by email', async () => {
    const res = await bff.get(
      `/bff/api/customers/search?${buildSearchCriteria({ filterGroups: [[{ field: 'email', value: '%jane%', conditionType: 'like' }]] })}`,
    );
    expect(res.status()).toBe(200);
    expect((await res.json()).items.map((c: Gql) => c.email)).toContain(CUSTOMER.email);
  });

  test('bulk: async product update is accepted by Magento', async () => {
    const res = await bff.post('/bff/api/async/bulk/products', {
      data: [{ product: { sku: '24-MB01', price: 34 } }],
    });
    expect(res.status(), await res.text()).toBe(202);
    const body = await res.json();
    expect(body.bulk_uuid).toBeTruthy();
    const status = await bff.get(`/bff/api/bulk/${body.bulk_uuid}/status`);
    expect(status.status(), await status.text()).toBe(200);
  });

  test('endpoints outside the allow-list are refused, and sign out ends the session', async () => {
    expect((await bff.get('/bff/api/store/storeConfigs')).status()).toBe(404);
    expect((await bff.post('/bff/auth/logout')).status()).toBe(200);
    expect((await bff.get('/bff/api/orders')).status()).toBe(401);
  });
});
