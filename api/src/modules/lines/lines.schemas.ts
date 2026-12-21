// Querystring local da listagem de ramos.
import { LINE_SORT_FIELDS, linesFilterSchema } from '@brokia/shared';
import { paginationQuerySchema, sortQuerySchema } from '../../shared/http/pagination.js';

export const listLinesQuerySchema = paginationQuerySchema
  .extend(linesFilterSchema.shape)
  .extend({ sort: sortQuerySchema(LINE_SORT_FIELDS, 'name:asc') });
