import type { MagentoSearchResult, RestCustomer, SearchCriteria } from '@magentov2/shared-types';
import { buildSearchCriteria } from '@magentov2/shared-utils';
import { api } from './http';

export const searchCustomers = (criteria: SearchCriteria) =>
  api.get<MagentoSearchResult<RestCustomer>>(`/customers/search?${buildSearchCriteria(criteria)}`).then((r) => r.data);
