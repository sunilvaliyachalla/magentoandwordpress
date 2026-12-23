import type { MagentoSearchResult, RestOrder, SearchCriteria } from '@magentov2/shared-types';
import { buildSearchCriteria } from '@magentov2/shared-utils';
import { api } from './http';

export const listOrders = (criteria: SearchCriteria) =>
  api.get<MagentoSearchResult<RestOrder>>(`/orders?${buildSearchCriteria(criteria)}`).then((r) => r.data);

/** Each returns the new invoice / shipment / credit memo id. */
export const invoiceOrder = (orderId: number) =>
  api.post<number>(`/order/${orderId}/invoice`, { capture: true, notify: true }).then((r) => r.data);

export const shipOrder = (orderId: number) =>
  api.post<number>(`/order/${orderId}/ship`, { notify: true }).then((r) => r.data);

export const refundOrder = (orderId: number) =>
  api.post<number>(`/order/${orderId}/refund`, { notify: true }).then((r) => r.data);
