import type { MagentoSearchResult, SearchCriteria, SourceItem } from '@magentov2/shared-types';
import { buildSearchCriteria } from '@magentov2/shared-utils';
import { api } from './http';

export const listSourceItems = (criteria: SearchCriteria) =>
  api.get<MagentoSearchResult<SourceItem>>(`/inventory/source-items?${buildSearchCriteria(criteria)}`).then((r) => r.data);

export const saveSourceItems = (sourceItems: SourceItem[]) =>
  api.post('/inventory/source-items', { sourceItems }).then((r) => r.data);
