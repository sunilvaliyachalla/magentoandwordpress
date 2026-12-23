/**
 * Adds a small sample catalog to a REAL Magento / Mage-OS install so the
 * real-backend checks (playwright.real.config.ts) have data to work with:
 * 2 categories, 3 products (one out of stock), 1 customer and 1 order.
 *
 *   MAGENTO_URL=http://localhost:8080 MAGENTO_ADMIN_USER=admin MAGENTO_ADMIN_PASSWORD=... node real-magento/seed.mjs
 *
 * Safe to re-run: existing categories, products and the customer are reused.
 * Only use it on a development store.
 */
const BASE = (process.env.MAGENTO_URL ?? 'http://localhost:8080').replace(/\/$/, '');
const ADMIN_USER = process.env.MAGENTO_ADMIN_USER ?? 'admin';
const ADMIN_PASSWORD = process.env.MAGENTO_ADMIN_PASSWORD;
const CUSTOMER = { email: 'jane@example.com', password: 'Password123', firstname: 'Jane', lastname: 'Doe' };

if (!ADMIN_PASSWORD) {
  console.error('Set MAGENTO_ADMIN_PASSWORD (and MAGENTO_URL / MAGENTO_ADMIN_USER if not the defaults).');
  process.exit(1);
}

async function call(method, path, body, token) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  if (!res.ok) throw new Error(`${method} ${path} -> ${res.status}: ${text.slice(0, 300)}`);
  return data;
}

async function gql(query, variables = {}, token) {
  const data = await call('POST', '/graphql', { query, variables }, token);
  if (data.errors?.length) throw new Error(`GraphQL: ${data.errors[0].message}`);
  return data.data;
}

const admin = await call('POST', '/rest/V1/integration/admin/token', { username: ADMIN_USER, password: ADMIN_PASSWORD });

/* Categories under the default root (id 2) */
async function ensureCategory(name, urlKey) {
  const found = await call(
    'GET',
    `/rest/V1/categories/list?searchCriteria[filter_groups][0][filters][0][field]=url_key&searchCriteria[filter_groups][0][filters][0][value]=${urlKey}`,
    undefined,
    admin,
  );
  if (found.items?.length) return found.items[0].id;
  const created = await call(
    'POST',
    '/rest/V1/categories',
    { category: { parent_id: 2, name, is_active: true, include_in_menu: true, custom_attributes: [{ attribute_code: 'url_key', value: urlKey }] } },
    admin,
  );
  return created.id;
}

const gear = await ensureCategory('Gear', 'gear');
const men = await ensureCategory('Men', 'men');
console.log(`Categories: Gear=${gear}, Men=${men}`);

/* Products (simple, visible in catalog and search) */
const PRODUCTS = [
  { sku: '24-MB01', name: 'Joust Duffle Bag', price: 34, qty: 100, category: gear, url: 'joust-duffle-bag' },
  { sku: '24-WG02', name: 'Didi Sport Watch', price: 92, qty: 12, category: gear, url: 'didi-sport-watch' },
  { sku: 'MS09', name: 'Ryker LumaTech Tee', price: 32, qty: 0, category: men, url: 'ryker-lumatech-tee' },
];

for (const p of PRODUCTS) {
  await call(
    'PUT',
    `/rest/all/V1/products/${encodeURIComponent(p.sku)}`,
    {
      product: {
        sku: p.sku,
        name: p.name,
        price: p.price,
        status: 1,
        visibility: 4,
        type_id: 'simple',
        attribute_set_id: 4,
        weight: 1,
        extension_attributes: {
          website_ids: [1],
          category_links: [{ position: 0, category_id: String(p.category) }],
          stock_item: { qty: p.qty, is_in_stock: p.qty > 0, manage_stock: true },
        },
        custom_attributes: [
          { attribute_code: 'url_key', value: p.url },
          { attribute_code: 'description', value: `<p>${p.name} for the Magentov2 demo store.</p>` },
          { attribute_code: 'short_description', value: `<p>${p.name}</p>` },
        ],
      },
    },
    admin,
  );
  console.log(`Product ${p.sku} saved`);
}

/* MSI stock on the default source. Magento creates no source item for a product
   saved out of stock through stock_item, so set every product here explicitly. */
await call(
  'POST',
  '/rest/V1/inventory/source-items',
  { sourceItems: PRODUCTS.map((p) => ({ sku: p.sku, source_code: 'default', quantity: p.qty, status: p.qty > 0 ? 1 : 0 })) },
  admin,
);
console.log('Stock saved on the default source');

/* Customer */
const existing = await call(
  'GET',
  `/rest/V1/customers/search?searchCriteria[filter_groups][0][filters][0][field]=email&searchCriteria[filter_groups][0][filters][0][value]=${encodeURIComponent(CUSTOMER.email)}`,
  undefined,
  admin,
);
if (!existing.items.length) {
  await call(
    'POST',
    '/rest/V1/customers',
    {
      customer: { email: CUSTOMER.email, firstname: CUSTOMER.firstname, lastname: CUSTOMER.lastname, website_id: 1, group_id: 1 },
      password: CUSTOMER.password,
    },
    admin,
  );
  console.log(`Customer ${CUSTOMER.email} created`);
}

/* One order for the customer, placed through the storefront GraphQL checkout */
const orders = await call(
  'GET',
  `/rest/V1/orders?searchCriteria[filter_groups][0][filters][0][field]=customer_email&searchCriteria[filter_groups][0][filters][0][value]=${encodeURIComponent(CUSTOMER.email)}&searchCriteria[pageSize]=1`,
  undefined,
  admin,
);
if (orders.total_count === 0) {
  const { generateCustomerToken } = await gql(
    'mutation($e: String!, $p: String!) { generateCustomerToken(email: $e, password: $p) { token } }',
    { e: CUSTOMER.email, p: CUSTOMER.password },
  );
  const token = generateCustomerToken.token;
  const { customerCart } = await gql('{ customerCart { id } }', {}, token);
  const cartId = customerCart.id;
  const added = await gql(
    'mutation($c: String!) { addProductsToCart(cartId: $c, cartItems: [{ sku: "24-MB01", quantity: 1 }]) { user_errors { message } } }',
    { c: cartId },
    token,
  );
  const [addError] = added.addProductsToCart.user_errors;
  if (addError) throw new Error(`Add to cart failed (run bin/magento indexer:reindex and retry): ${addError.message}`);
  const address = {
    firstname: 'Jane', lastname: 'Doe', street: ['1 Main Street'], city: 'Austin', region: 'TX',
    postcode: '73301', country_code: 'US', telephone: '5125550100', save_in_address_book: false,
  };
  await gql(
    'mutation($c: String!, $a: CartAddressInput!) { setShippingAddressesOnCart(input: { cart_id: $c, shipping_addresses: [{ address: $a }] }) { cart { id } } }',
    { c: cartId, a: address },
    token,
  );
  await gql(
    'mutation($c: String!, $a: CartAddressInput!) { setBillingAddressOnCart(input: { cart_id: $c, billing_address: { address: $a } }) { cart { id } } }',
    { c: cartId, a: address },
    token,
  );
  await gql(
    'mutation($c: String!) { setShippingMethodsOnCart(input: { cart_id: $c, shipping_methods: [{ carrier_code: "flatrate", method_code: "flatrate" }] }) { cart { id } } }',
    { c: cartId },
    token,
  );
  await gql(
    'mutation($c: String!) { setPaymentMethodOnCart(input: { cart_id: $c, payment_method: { code: "checkmo" } }) { cart { id } } }',
    { c: cartId },
    token,
  );
  const { placeOrder } = await gql(
    'mutation($c: String!) { placeOrder(input: { cart_id: $c }) { orderV2 { number } } }',
    { c: cartId },
    token,
  );
  console.log(`Order ${placeOrder.orderV2.number} placed for ${CUSTOMER.email}`);
}

console.log('Seed complete. Reindex if products do not show yet: bin/magento indexer:reindex');
