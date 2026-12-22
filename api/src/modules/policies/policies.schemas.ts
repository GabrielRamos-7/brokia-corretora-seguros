// Querystring local da listagem de apólices.
import { POLICY_SORT_FIELDS, policiesFilterSchema } from '@brokia/shared';
import { paginationQuerySchema, sortQuerySchema } from '../../shared/http/pagination.js';

export const listPoliciesQuerySchema = paginationQuerySchema
  .extend(policiesFilterSchema.shape)
  .extend({ sort: sortQuerySchema(POLICY_SORT_FIELDS) });
