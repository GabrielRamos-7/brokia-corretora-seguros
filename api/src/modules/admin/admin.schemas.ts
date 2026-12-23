// Querystrings e params locais da administração; os contratos públicos vêm de @brokia/shared.
import {
  ADMIN_BROKERAGE_SORT_FIELDS,
  adminAuditLogsFilterSchema,
  adminBrokeragesFilterSchema,
  adminEntitiesFilterSchema,
  adminUsersFilterSchema,
} from '@brokia/shared';
import { z } from 'zod';
import { paginationQuerySchema, sortQuerySchema } from '../../shared/http/pagination.js';

export const listBrokeragesQuerySchema = z.intersection(
  paginationQuerySchema.extend({ sort: sortQuerySchema(ADMIN_BROKERAGE_SORT_FIELDS) }),
  adminBrokeragesFilterSchema,
);
export type ListBrokeragesQuery = z.infer<typeof listBrokeragesQuerySchema>;

export const listUsersQuerySchema = paginationQuerySchema.extend(adminUsersFilterSchema.shape);
export type ListUsersQuery = z.infer<typeof listUsersQuerySchema>;

export const listEntitiesQuerySchema = z.intersection(
  paginationQuerySchema,
  adminEntitiesFilterSchema,
);
export type ListEntitiesQuery = z.infer<typeof listEntitiesQuerySchema>;

export const listAdminAuditLogsQuerySchema = z.intersection(
  paginationQuerySchema,
  adminAuditLogsFilterSchema,
);
export type ListAdminAuditLogsQuery = z.infer<typeof listAdminAuditLogsQuerySchema>;

/** :id de usuário: os ids do Better Auth são UUID, mas a validação fica genérica. */
export const userParamsSchema = z.object({ id: z.string().min(1).max(60) }).strict();
