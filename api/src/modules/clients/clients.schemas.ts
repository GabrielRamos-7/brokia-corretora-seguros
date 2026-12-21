// Querystring local da listagem: paginação + filtros do contrato + ordenação permitida.
import { CLIENT_SORT_FIELDS, clientsFilterSchema } from '@brokia/shared';
import { paginationQuerySchema, sortQuerySchema } from '../../shared/http/pagination.js';

export const listClientsQuerySchema = paginationQuerySchema
  .extend(clientsFilterSchema.shape)
  .extend({ sort: sortQuerySchema(CLIENT_SORT_FIELDS) });
