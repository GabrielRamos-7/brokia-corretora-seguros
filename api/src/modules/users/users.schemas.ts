// Querystrings e params locais: os contratos públicos vêm direto de @brokia/shared.
import {
  auditLogsFilterSchema,
  invitationsFilterSchema,
  membersFilterSchema,
} from '@brokia/shared';
import { z } from 'zod';
import { paginationQuerySchema } from '../../shared/http/pagination.js';

export const listMembersQuerySchema = paginationQuerySchema.extend(membersFilterSchema.shape);
export const listInvitationsQuerySchema = paginationQuerySchema.extend(
  invitationsFilterSchema.shape,
);
export const listAuditLogsQuerySchema = z.intersection(
  paginationQuerySchema,
  auditLogsFilterSchema,
);

/** :id do convite (UUID v4 aleatório). */
export const invitationParamsSchema = z.object({ id: z.uuid() }).strict();
