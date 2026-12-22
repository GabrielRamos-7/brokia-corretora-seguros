// Querystring local da listagem de propostas.
import { PROPOSAL_SORT_FIELDS, proposalsFilterSchema } from '@brokia/shared';
import { paginationQuerySchema, sortQuerySchema } from '../../shared/http/pagination.js';

export const listProposalsQuerySchema = paginationQuerySchema
  .extend(proposalsFilterSchema.shape)
  .extend({ sort: sortQuerySchema(PROPOSAL_SORT_FIELDS) });
