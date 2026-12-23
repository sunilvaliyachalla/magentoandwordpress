import type { BulkOperationResponse, MagentoSearchResult, RestProduct, SearchCriteria } from '@magentov2/shared-types';
import { buildSearchCriteria } from '@magentov2/shared-utils';
import { api } from './http';

export const listProducts = (criteria: SearchCriteria) =>
  api.get<MagentoSearchResult<RestProduct>>(`/products?${buildSearchCriteria(criteria)}`).then((r) => r.data);

export const getProduct = (sku: string) =>
  api.get<RestProduct>(`/products/${encodeURIComponent(sku)}`).then((r) => r.data);

export const updateProduct = (sku: string, product: Partial<RestProduct>) =>
  api.put<RestProduct>(`/products/${encodeURIComponent(sku)}`, { product: { sku, ...product } }).then((r) => r.data);

/** Queued through RabbitMQ: POST /rest/async/bulk/V1/products */
export const bulkUpsertProducts = (products: Partial<RestProduct>[]) =>
  api.post<BulkOperationResponse>('/async/bulk/products', products.map((product) => ({ product }))).then((r) => r.data);

export const bulkStatus = (uuid: string) =>
  api.get<{ operations_list: { id: number; status: number; result_message: string | null }[] }>(`/bulk/${uuid}/status`).then((r) => r.data);
