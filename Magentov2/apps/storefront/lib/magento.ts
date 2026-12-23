import 'server-only';
import type { Cart, Category, Money, Product, StockStatus } from '@magentov2/shared-types';
import { magentoMutation, magentoQuery } from './graphql/client';
import {
  CART_QUERY,
  CATEGORIES_QUERY,
  CATEGORY_QUERY,
  CUSTOMER_CART_QUERY,
  CUSTOMER_QUERY,
  PRODUCT_BY_URL_KEY_QUERY,
  PRODUCTS_QUERY,
} from './graphql/queries';

/* ---------------- raw GraphQL shapes ---------------- */

interface RawMoney {
  value: number | null;
  currency: string | null;
}

interface RawProduct {
  uid: string;
  sku: string;
  name: string;
  url_key: string;
  stock_status: StockStatus | null;
  small_image: { url: string; label: string | null } | null;
  price_range: {
    minimum_price: { final_price: RawMoney; regular_price: RawMoney };
  };
  meta_title?: string | null;
  meta_description?: string | null;
  short_description?: { html: string } | null;
  description?: { html: string } | null;
  media_gallery?: { url: string; label: string | null }[] | null;
}

interface RawCart {
  id: string;
  total_quantity: number;
  items: ({
    uid: string;
    quantity: number;
    product: { sku: string; name: string };
    prices: { row_total: RawMoney } | null;
  } | null)[];
  prices: { grand_total: RawMoney | null } | null;
}

/* ---------------- mappers ---------------- */

const money = (m: RawMoney | null | undefined): Money => ({
  value: m?.value ?? 0,
  currency: m?.currency ?? 'USD',
});

export interface ProductDetail extends Product {
  gallery: { url: string; label: string | null }[];
  metaTitle?: string;
  metaDescription?: string;
}

function toProduct(p: RawProduct): ProductDetail {
  return {
    uid: p.uid,
    sku: p.sku,
    name: p.name,
    urlKey: p.url_key,
    price: money(p.price_range.minimum_price.final_price),
    regularPrice: money(p.price_range.minimum_price.regular_price),
    stockStatus: p.stock_status ?? 'OUT_OF_STOCK',
    image: p.small_image,
    shortDescription: p.short_description?.html,
    description: p.description?.html,
    gallery: p.media_gallery ?? [],
    metaTitle: p.meta_title ?? undefined,
    metaDescription: p.meta_description ?? undefined,
  };
}

export function toCart(c: RawCart): Cart {
  return {
    id: c.id,
    totalQuantity: c.total_quantity,
    grandTotal: c.prices?.grand_total ? money(c.prices.grand_total) : null,
    items: c.items.filter((i) => i !== null).map((i) => ({
      uid: i.uid,
      sku: i.product.sku,
      name: i.product.name,
      quantity: i.quantity,
      rowTotal: money(i.prices?.row_total),
    })),
  };
}

/* ---------------- result helper ---------------- */

export type Result<T> = { ok: true; data: T; error: null } | { ok: false; data: null; error: string };

async function attempt<T>(fn: () => Promise<T>): Promise<Result<T>> {
  try {
    return { ok: true, data: await fn(), error: null };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error('[magento]', message);
    return { ok: false, data: null, error: message };
  }
}

/* ---------------- catalog (public, cached) ---------------- */

export interface ProductList {
  items: Product[];
  totalCount: number;
  totalPages: number;
}

interface ProductsResponse {
  products: {
    total_count: number;
    page_info: { current_page: number; total_pages: number };
    items: RawProduct[];
  };
}

function getProducts(variables: Record<string, unknown>, tags: string[]): Promise<Result<ProductList>> {
  return attempt(async () => {
    const data = await magentoQuery<ProductsResponse>(PRODUCTS_QUERY, {
      variables,
      revalidate: 60,
      tags,
    });
    return {
      items: data.products.items.map(toProduct),
      totalCount: data.products.total_count,
      totalPages: data.products.page_info.total_pages,
    };
  });
}

/** Magento needs either `search` or `filter`; a price range matches the whole catalog. */
export const getFeaturedProducts = (page = 1) =>
  getProducts({ filter: { price: { from: '0' } }, pageSize: 12, currentPage: page }, ['products']);

export const searchProducts = (search: string, page = 1) =>
  getProducts({ search, pageSize: 12, currentPage: page }, ['products']);

export const getCategoryProducts = (uid: string, page = 1) =>
  getProducts({ filter: { category_uid: { eq: uid } }, pageSize: 12, currentPage: page }, [
    'products',
    `category:${uid}`,
  ]);

export function getProduct(urlKey: string): Promise<Result<ProductDetail | null>> {
  return attempt(async () => {
    const data = await magentoQuery<{ products: { items: RawProduct[] } }>(PRODUCT_BY_URL_KEY_QUERY, {
      variables: { urlKey },
      revalidate: 300,
      tags: ['products', `product:${urlKey}`],
    });
    const [first] = data.products.items;
    return first ? toProduct(first) : null;
  });
}

interface RawCategory {
  uid: string;
  name: string;
  url_key: string;
}

const toCategory = (c: RawCategory): Category => ({ uid: c.uid, name: c.name, urlKey: c.url_key });

export function getCategories(): Promise<Result<Category[]>> {
  return attempt(async () => {
    const data = await magentoQuery<{ categories: { items: RawCategory[] } }>(CATEGORIES_QUERY, {
      revalidate: 600,
      tags: ['categories'],
    });
    return data.categories.items.map(toCategory);
  });
}

export function getCategory(uid: string): Promise<Result<Category | null>> {
  return attempt(async () => {
    const data = await magentoQuery<{ categories: { items: RawCategory[] } }>(CATEGORY_QUERY, {
      variables: { uid },
      revalidate: 600,
      tags: ['categories'],
    });
    const [first] = data.categories.items;
    return first ? toCategory(first) : null;
  });
}

/* ---------------- cart & customer (private, never cached) ---------------- */

export function getCart(cartId: string, token?: string): Promise<Result<Cart>> {
  return attempt(async () => {
    const data = await magentoMutation<{ cart: RawCart }>(CART_QUERY, {
      variables: { cartId },
      token,
    });
    return toCart(data.cart);
  });
}

export async function getCustomerCartId(token: string): Promise<string> {
  const data = await magentoMutation<{ customerCart: { id: string } }>(CUSTOMER_CART_QUERY, { token });
  return data.customerCart.id;
}

export interface CustomerOverview {
  firstname: string;
  lastname: string;
  email: string;
  orders: { number: string; date: string; status: string; total: Money }[];
}

export function getCustomer(token: string): Promise<Result<CustomerOverview>> {
  return attempt(async () => {
    const data = await magentoMutation<{
      customer: {
        firstname: string;
        lastname: string;
        email: string;
        orders: {
          items: {
            number: string;
            order_date: string;
            status: string;
            total: { grand_total: RawMoney };
          }[];
        } | null;
      };
    }>(CUSTOMER_QUERY, { token });
    const c = data.customer;
    return {
      firstname: c.firstname,
      lastname: c.lastname,
      email: c.email,
      orders: (c.orders?.items ?? []).map((o) => ({
        number: o.number,
        date: o.order_date,
        status: o.status,
        total: money(o.total.grand_total),
      })),
    };
  });
}
