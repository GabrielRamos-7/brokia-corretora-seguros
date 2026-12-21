// Querystring local da listagem de coberturas.
import { COVERAGE_SORT_FIELDS, coveragesFilterSchema } from '@brokia/shared';
import { paginationQuerySchema, sortQuerySchema } from '../../shared/http/pagination.js';

export const listCoveragesQuerySchema = paginationQuerySchema
  .extend(coveragesFilterSchema.shape)
  .extend({ sort: sortQuerySchema(COVERAGE_SORT_FIELDS, 'name:asc') });
