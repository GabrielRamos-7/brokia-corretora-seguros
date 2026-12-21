// Querystring da listagem: filtros de @brokia/shared + paginação da API.
import { notificationsFilterSchema } from '@brokia/shared';
import { paginationQuerySchema } from '../../shared/http/pagination.js';

export const listNotificationsQuerySchema = paginationQuerySchema.extend(
  notificationsFilterSchema.shape,
);
