/**
 * Shared TypeScript models for the Magentov2 storefront (GraphQL) and ERP (REST).
 * They describe the app-facing shape; each app maps Magento's raw responses to them.
 */

export interface Money {
  value: number;
  currency: string;
}

export type StockStatus = 'IN_STOCK' | 'OUT_OF_STOCK';

export interface ProductImage {
  url: string;
  label: string | null;
}

/** Product as the storefront shows it (from GraphQL). */
export interface Product {
  uid: string;
  sku: string;
  name: string;
  urlKey: string;
  price: Money;
  regularPrice?: Money;
  stockStatus: StockStatus;
  image: ProductImage | null;
  shortDescription?: string;
  description?: string;
}

export interface Category {
  uid: string;
  name: string;
  urlKey: string;
  children?: Category[];
}

export interface CartItem {
  uid: string;
  sku: string;
  name: string;
  quantity: number;
  rowTotal: Money;
}

export interface Cart {
  id: string;
  items: CartItem[];
  totalQuantity: number;
  grandTotal: Money | null;
}

export interface CustomerAddress {
  firstname: string;
  lastname: string;
  street: string[];
  city: string;
  postcode: string;
  countryCode: string;
  telephone?: string;
}

export interface Customer {
  id?: number;
  email: string;
  firstname: string;
  lastname: string;
  addresses?: CustomerAddress[];
}

/* ------------------------------------------------------------------ */
/* Magento REST shapes used by the ERP portal                          */
/* ------------------------------------------------------------------ */

export interface MagentoSearchResult<T> {
  items: T[];
  total_count: number;
  search_criteria?: unknown;
}

export interface FilterCondition {
  field: string;
  value: string | number;
  conditionType?:
    | 'eq'
    | 'neq'
    | 'like'
    | 'in'
    | 'nin'
    | 'gt'
    | 'gteq'
    | 'lt'
    | 'lteq'
    | 'from'
    | 'to';
}

export interface SearchCriteria {
  /** Each inner array is OR'ed; the groups are AND'ed (Magento semantics). */
  filterGroups?: FilterCondition[][];
  sortOrders?: { field: string; direction: 'ASC' | 'DESC' }[];
  pageSize?: number;
  currentPage?: number;
}

/** Product as returned by GET /rest/V1/products */
export interface RestProduct {
  id: number;
  sku: string;
  name: string;
  price: number;
  status: 1 | 2;
  visibility: number;
  type_id: string;
  attribute_set_id: number;
  updated_at?: string;
  extension_attributes?: {
    stock_item?: { qty: number; is_in_stock: boolean };
  };
}

/** MSI source item: GET/POST /rest/V1/inventory/source-items */
export interface SourceItem {
  sku: string;
  source_code: string;
  quantity: number;
  status: 0 | 1;
}

export interface RestOrderItem {
  item_id: number;
  sku: string;
  name: string;
  qty_ordered: number;
  price: number;
}

/** Order as returned by GET /rest/V1/orders */
export interface RestOrder {
  entity_id: number;
  increment_id: string;
  state: string;
  status: string;
  created_at: string;
  customer_email: string;
  customer_firstname?: string;
  customer_lastname?: string;
  grand_total: number;
  order_currency_code: string;
  total_qty_ordered: number;
  items: RestOrderItem[];
}

export interface RestCustomer {
  id: number;
  email: string;
  firstname: string;
  lastname: string;
  created_at: string;
  group_id: number;
  website_id: number;
}

/** Response of POST /rest/async/bulk/V1/... */
export interface BulkOperationResponse {
  bulk_uuid: string;
  request_items: { id: number; data_hash: string; status: string }[];
  errors: boolean;
}

/** What the ERP BFF tells the browser about the logged-in admin. */
export interface ErpSession {
  username: string;
  expiresAt: string;
}
