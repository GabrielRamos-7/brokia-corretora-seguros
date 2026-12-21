// Querystring local da listagem de seguradoras.
import { INSURER_SORT_FIELDS, insurersFilterSchema } from '@brokia/shared';
import { paginationQuerySchema, sortQuerySchema } from '../../shared/http/pagination.js';

export const listInsurersQuerySchema = paginationQuerySchema
  .extend(insurersFilterSchema.shape)
  .extend({ sort: sortQuerySchema(INSURER_SORT_FIELDS) });
