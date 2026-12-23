/**
 * A small in-memory stand-in for Magento 2, used only by the Playwright tests.
 * It answers the GraphQL operations the storefront sends and the REST endpoints
 * the ERP BFF proxies, with just enough behaviour to click through every page.
 * It is NOT Magento: run the real backend (backend/bin/setup) for real testing.
 */
import http from 'node:http';

const PORT = Number(process.env.MOCK_MAGENTO_PORT ?? 9911);
const BASE = `http://localhost:${PORT}`;

const ADMIN = { username: 'admin', password: 'Admin123!' };
const CUSTOMER = { email: 'jane@example.com', password: 'Password123', firstname: 'Jane', lastname: 'Doe' };

/* ------------------------------------------------------------------ */
/* Data                                                                */
/* ------------------------------------------------------------------ */

const categories = [
  { id: 3, uid: 'Mw==', name: 'Gear', url_key: 'gear' },
  { id: 4, uid: 'NA==', name: 'Men', url_key: 'men' },
];

const COLORS = ['#1f4fd8', '#d8731f', '#1fa36b'];
let products, customers, orders, carts, customerCarts, customerTokens, adminTokens;

/** (Re)load the seed data. Tests call POST /__reset so each starts from the same state. */
function seed() {
  products = [
  { id: 1, sku: '24-MB01', name: 'Joust Duffle Bag', url_key: 'joust-duffle-bag', price: 34, regular: 40, qty: 100, category: 'Mw==' },
  { id: 2, sku: '24-WG02', name: 'Didi Sport Watch', url_key: 'didi-sport-watch', price: 92, regular: 92, qty: 12, category: 'Mw==' },
  { id: 3, sku: 'MS09', name: 'Ryker LumaTech Tee', url_key: 'ryker-lumatech-tee', price: 32, regular: 32, qty: 0, category: 'NA==' },
].map((p, i) => ({ ...p, color: COLORS[i] }));

  customers = [
  { id: 1, ...CUSTOMER, created_at: '2026-11-02 09:15:00', orders: [
    { number: '000000101', order_date: '2026-12-01 10:00:00', status: 'Processing', total: 66 },
  ] },
];

  orders = [
  { entity_id: 1, increment_id: '000000101', state: 'processing', status: 'processing', created_at: '2026-12-01 10:00:00', customer_email: CUSTOMER.email, customer_firstname: 'Jane', customer_lastname: 'Doe', grand_total: 66, order_currency_code: 'USD', total_qty_ordered: 2, items: [] },
  { entity_id: 2, increment_id: '000000102', state: 'new', status: 'pending', created_at: '2026-12-20 16:30:00', customer_email: 'sam@example.com', customer_firstname: 'Sam', customer_lastname: 'Lee', grand_total: 92, order_currency_code: 'USD', total_qty_ordered: 1, items: [] },
];

  carts = new Map(); // id -> { items: [{ uid, sku, quantity }] }
  customerCarts = new Map(); // email -> cart id
  customerTokens = new Map(); // token -> email
  adminTokens = new Set();
}
seed();

let seq = 1;
const nextId = (prefix) => `${prefix}${Date.now().toString(36)}${(seq++).toString(36)}`;

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

const money = (value) => ({ value, currency: 'USD' });

function gqlProduct(p) {
  return {
    uid: Buffer.from(String(p.id)).toString('base64'),
    sku: p.sku,
    name: p.name,
    url_key: p.url_key,
    stock_status: p.qty > 0 ? 'IN_STOCK' : 'OUT_OF_STOCK',
    small_image: { url: `${BASE}/media/${p.sku}.svg`, label: p.name },
    price_range: { minimum_price: { final_price: money(p.price), regular_price: money(p.regular) } },
    meta_title: p.name,
    meta_description: `Buy ${p.name}`,
    short_description: { html: `<p>${p.name} from the Magentov2 test catalog.</p>` },
    description: { html: '<p>Durable, comfortable and ready for anything.</p>' },
    media_gallery: [{ url: `${BASE}/media/${p.sku}.svg`, label: p.name }],
  };
}

function gqlCart(id) {
  const cart = carts.get(id);
  const items = cart.items.map((i) => {
    const p = products.find((x) => x.sku === i.sku);
    return { uid: i.uid, quantity: i.quantity, product: { sku: p.sku, name: p.name }, prices: { row_total: money(p.price * i.quantity) } };
  });
  return {
    id,
    total_quantity: cart.items.reduce((s, i) => s + i.quantity, 0),
    items,
    prices: { grand_total: money(items.reduce((s, i) => s + i.prices.row_total.value, 0)) },
  };
}

function restProduct(p) {
  return { id: p.id, sku: p.sku, name: p.name, price: p.price, status: 1, visibility: 4, type_id: 'simple', attribute_set_id: 4, updated_at: '2026-12-22 08:00:00', extension_attributes: { stock_item: { qty: p.qty, is_in_stock: p.qty > 0 } } };
}

/** Read searchCriteria[filter_groups][g][filters][f][field|value|condition_type] from a URL. */
function filtersFrom(url) {
  const filters = {};
  for (const [key, value] of url.searchParams) {
    const m = key.match(/^searchCriteria\[filter_groups\]\[(\d+)\]\[filters\]\[(\d+)\]\[(\w+)\]$/);
    if (m) (filters[`${m[1]}.${m[2]}`] ??= {})[m[3]] = value;
  }
  const groups = {};
  for (const [k, f] of Object.entries(filters)) (groups[k.split('.')[0]] ??= []).push(f);
  return Object.values(groups);
}

function matches(row, groups) {
  return groups.every((group) =>
    group.some((f) => {
      const v = String(row[f.field] ?? '').toLowerCase();
      const want = String(f.value).toLowerCase();
      if (f.condition_type === 'like') return v.includes(want.replaceAll('%', ''));
      return v === want;
    }),
  );
}

function page(url, rows) {
  const size = Number(url.searchParams.get('searchCriteria[pageSize]') ?? 20);
  const current = Number(url.searchParams.get('searchCriteria[currentPage]') ?? 1);
  return { items: rows.slice((current - 1) * size, current * size), total_count: rows.length };
}

/* ------------------------------------------------------------------ */
/* GraphQL                                                             */
/* ------------------------------------------------------------------ */

class GqlError extends Error {}

function bearer(req) {
  return (req.headers.authorization ?? '').replace(/^Bearer /, '');
}

function graphql(req, query, v) {
  const op = query.match(/(?:query|mutation)\s+(\w+)/)?.[1];
  const token = bearer(req);
  const email = customerTokens.get(token);
  const cartOrFail = (id) => {
    if (!carts.has(id)) throw new GqlError(`Could not find a cart with ID "${id}"`);
    return id;
  };

  switch (op) {
    case 'Products': {
      let list = products;
      if (v.search) list = list.filter((p) => p.name.toLowerCase().includes(String(v.search).toLowerCase()));
      const cat = v.filter?.category_uid?.eq;
      if (cat) list = list.filter((p) => p.category === cat);
      return { products: { total_count: list.length, page_info: { current_page: 1, total_pages: 1 }, items: list.map(gqlProduct) } };
    }
    case 'ProductByUrlKey':
      return { products: { items: products.filter((p) => p.url_key === v.urlKey).map(gqlProduct) } };
    case 'Categories':
      return { categories: { items: categories.map(({ uid, name, url_key }) => ({ uid, name, url_key })) } };
    case 'Category':
      return { categories: { items: categories.filter((c) => c.uid === v.uid).map(({ uid, name, url_key }) => ({ uid, name, url_key })) } };
    case 'CreateEmptyCart': {
      const id = nextId('guest');
      carts.set(id, { items: [] });
      return { createEmptyCart: id };
    }
    case 'Cart':
      return { cart: gqlCart(cartOrFail(v.cartId)) };
    case 'AddProductsToCart': {
      const cart = carts.get(cartOrFail(v.cartId));
      const user_errors = [];
      for (const item of v.items) {
        const p = products.find((x) => x.sku === item.sku);
        if (!p) { user_errors.push({ code: 'PRODUCT_NOT_FOUND', message: `Could not find a product with SKU "${item.sku}"` }); continue; }
        if (p.qty < item.quantity) { user_errors.push({ code: 'INSUFFICIENT_STOCK', message: 'The requested qty is not available' }); continue; }
        const existing = cart.items.find((i) => i.sku === item.sku);
        if (existing) existing.quantity += item.quantity;
        else cart.items.push({ uid: nextId('item'), sku: item.sku, quantity: item.quantity });
      }
      return { addProductsToCart: { cart: gqlCart(v.cartId), user_errors } };
    }
    case 'UpdateCartItems': {
      const cart = carts.get(cartOrFail(v.cartId));
      const item = cart.items.find((i) => i.uid === v.uid);
      if (item) item.quantity = v.quantity;
      return { updateCartItems: { cart: gqlCart(v.cartId) } };
    }
    case 'RemoveItemFromCart': {
      const cart = carts.get(cartOrFail(v.cartId));
      cart.items = cart.items.filter((i) => i.uid !== v.uid);
      return { removeItemFromCart: { cart: gqlCart(v.cartId) } };
    }
    case 'GenerateCustomerToken': {
      const c = customers.find((x) => x.email === v.email && x.password === v.password);
      if (!c) throw new GqlError('The account sign-in was incorrect or your account is disabled temporarily. Please wait and try again later.');
      const t = nextId('cust');
      customerTokens.set(t, c.email);
      return { generateCustomerToken: { token: t } };
    }
    case 'RevokeCustomerToken':
      customerTokens.delete(token);
      return { revokeCustomerToken: { result: true } };
    case 'CreateCustomer': {
      if (customers.some((c) => c.email === v.input.email)) throw new GqlError('A customer with the same email address already exists in an associated website.');
      customers.push({ id: customers.length + 1, ...v.input, created_at: '2026-12-23 12:00:00', orders: [] });
      return { createCustomerV2: { customer: { email: v.input.email } } };
    }
    case 'CustomerCart': {
      if (!email) throw new GqlError("The current customer isn't authorized.");
      if (!customerCarts.has(email)) {
        const id = nextId('cust-cart');
        carts.set(id, { items: [] });
        customerCarts.set(email, id);
      }
      return { customerCart: { id: customerCarts.get(email) } };
    }
    case 'MergeCarts': {
      const source = carts.get(cartOrFail(v.source));
      const dest = carts.get(cartOrFail(v.destination));
      for (const i of source.items) {
        const e = dest.items.find((d) => d.sku === i.sku);
        if (e) e.quantity += i.quantity;
        else dest.items.push(i);
      }
      carts.delete(v.source);
      return { mergeCarts: { id: v.destination } };
    }
    case 'Customer': {
      const c = customers.find((x) => x.email === email);
      if (!c) throw new GqlError("The current customer isn't authorized.");
      return {
        customer: {
          firstname: c.firstname,
          lastname: c.lastname,
          email: c.email,
          orders: { items: c.orders.map((o) => ({ number: o.number, order_date: o.order_date, status: o.status, total: { grand_total: money(o.total) } })) },
        },
      };
    }
    default:
      throw new GqlError(`Mock Magento does not know the operation "${op}"`);
  }
}

/* ------------------------------------------------------------------ */
/* REST                                                                */
/* ------------------------------------------------------------------ */

function rest(req, url, body) {
  const path = url.pathname;
  if (path === '/rest/V1/integration/admin/token' && req.method === 'POST') {
    if (body?.username === ADMIN.username && body?.password === ADMIN.password) {
      const t = nextId('admin');
      adminTokens.add(t);
      return [200, t];
    }
    return [401, { message: 'The account sign-in was incorrect or your account is disabled temporarily. Please wait and try again later.' }];
  }
  if (!adminTokens.has(bearer(req))) return [401, { message: 'The consumer isn\'t authorized to access %resources.', parameters: { resources: 'Magento_Catalog::products' } }];

  let m;
  if (path === '/rest/V1/products' && req.method === 'GET') {
    return [200, page(url, products.map(restProduct).filter((p) => matches(p, filtersFrom(url))))];
  }
  if ((m = path.match(/^\/rest\/V1\/products\/(.+)$/)) && req.method === 'PUT') {
    const p = products.find((x) => x.sku === decodeURIComponent(m[1]));
    if (!p) return [404, { message: 'The product that was requested doesn\'t exist. Verify the product and try again.' }];
    if (body.product?.name) p.name = body.product.name;
    if (body.product?.price !== undefined) p.price = Number(body.product.price);
    return [200, restProduct(p)];
  }
  if (path === '/rest/async/bulk/V1/products' && req.method === 'POST') {
    return [202, { bulk_uuid: nextId('bulk-'), request_items: body.map((_, i) => ({ id: i, data_hash: 'x', status: 'accepted' })), errors: false }];
  }
  if (path === '/rest/V1/inventory/source-items' && req.method === 'GET') {
    const rows = products.map((p) => ({ sku: p.sku, source_code: 'default', quantity: p.qty, status: p.qty > 0 ? 1 : 0 }));
    return [200, page(url, rows.filter((r) => matches(r, filtersFrom(url))))];
  }
  if (path === '/rest/V1/inventory/source-items' && req.method === 'POST') {
    for (const item of body.sourceItems) {
      const p = products.find((x) => x.sku === item.sku);
      if (p) p.qty = Number(item.quantity);
    }
    return [200, []];
  }
  if (path === '/rest/V1/orders' && req.method === 'GET') {
    return [200, page(url, orders.filter((o) => matches(o, filtersFrom(url))))];
  }
  if ((m = path.match(/^\/rest\/V1\/order\/(\d+)\/(invoice|ship|refund)$/)) && req.method === 'POST') {
    const o = orders.find((x) => x.entity_id === Number(m[1]));
    if (!o) return [404, { message: 'The entity that was requested doesn\'t exist.' }];
    o.state = { invoice: 'processing', ship: 'complete', refund: 'closed' }[m[2]];
    o.status = o.state;
    return [200, seq++];
  }
  if (path === '/rest/V1/customers/search' && req.method === 'GET') {
    const rows = customers.map(({ id, email, firstname, lastname, created_at }) => ({ id, email, firstname, lastname, created_at, group_id: 1, website_id: 1 }));
    return [200, page(url, rows.filter((r) => matches(r, filtersFrom(url))))];
  }
  return [404, { message: `Mock Magento has no route for ${req.method} ${path}` }];
}

/* ------------------------------------------------------------------ */
/* Server                                                              */
/* ------------------------------------------------------------------ */

function productSvg(sku) {
  const p = products.find((x) => x.sku === sku) ?? { name: sku, color: '#888' };
  return `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600" viewBox="0 0 600 600">
  <rect width="600" height="600" fill="${p.color}"/>
  <circle cx="300" cy="250" r="120" fill="#ffffff" opacity="0.25"/>
  <text x="300" y="470" font-family="Arial, sans-serif" font-size="40" fill="#fff" text-anchor="middle">${p.name}</text>
</svg>`;
}

http
  .createServer(async (req, res) => {
    let raw = '';
    for await (const chunk of req) raw += chunk;
    const url = new URL(req.url, BASE);
    const send = (status, data, type = 'application/json') => {
      res.writeHead(status, { 'Content-Type': type });
      res.end(type === 'application/json' ? JSON.stringify(data) : data);
    };

    try {
      if (url.pathname === '/health') return send(200, { ok: true });
      if (url.pathname === '/__reset' && req.method === 'POST') {
        seed();
        return send(200, { ok: true });
      }
      if (url.pathname.startsWith('/media/')) {
        return send(200, productSvg(decodeURIComponent(url.pathname.slice(7, -4))), 'image/svg+xml');
      }
      if (url.pathname === '/graphql') {
        const payload = req.method === 'GET'
          ? { query: url.searchParams.get('query') ?? '', variables: JSON.parse(url.searchParams.get('variables') ?? '{}') }
          : JSON.parse(raw || '{}');
        try {
          return send(200, { data: graphql(req, payload.query, payload.variables ?? {}) });
        } catch (err) {
          if (err instanceof GqlError) return send(200, { errors: [{ message: err.message, extensions: { category: 'graphql-input' } }] });
          throw err;
        }
      }
      if (url.pathname.startsWith('/rest/')) {
        const [status, data] = rest(req, url, raw ? JSON.parse(raw) : undefined);
        return send(status, data);
      }
      send(404, { message: 'Not found' });
    } catch (err) {
      console.error(err);
      send(500, { message: String(err) });
    }
  })
  .listen(PORT, () => console.log(`Mock Magento listening on ${BASE}`));
