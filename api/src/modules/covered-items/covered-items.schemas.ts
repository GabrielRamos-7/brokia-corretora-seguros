// Querystring local da listagem de itens cobertos.
import { COVERED_ITEM_SORT_FIELDS, coveredItemsFilterSchema } from '@brokia/shared';
import { paginationQuerySchema, sortQuerySchema } from '../../shared/http/pagination.js';

export const listCoveredItemsQuerySchema = paginationQuerySchema
  .extend(coveredItemsFilterSchema.shape)
  .extend({ sort: sortQuerySchema(COVERED_ITEM_SORT_FIELDS) });
