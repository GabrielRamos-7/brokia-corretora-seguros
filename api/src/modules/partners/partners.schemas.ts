// Querystring local da listagem de agentes e produtores.
import { PARTNER_SORT_FIELDS, partnersFilterSchema } from '@brokia/shared';
import { paginationQuerySchema, sortQuerySchema } from '../../shared/http/pagination.js';

export const listPartnersQuerySchema = paginationQuerySchema
  .extend(partnersFilterSchema.shape)
  .extend({ sort: sortQuerySchema(PARTNER_SORT_FIELDS, 'name:asc') });
