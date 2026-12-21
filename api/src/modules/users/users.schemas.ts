// Contratos públicos em @brokia/shared (PRD, seção 5.2). Querystrings ganham a paginação aqui.
import {
  auditLogsFilterSchema,
  invitationsFilterSchema,
  membersFilterSchema,
} from '@brokia/shared';
import { z } from 'zod';
import { paginationQuerySchema } from '../../shared/http/pagination.js';

export {
  acceptExistingResponseSchema,
  acceptInvitationBodySchema,
  auditLogResponseSchema,
  createInvitationBodySchema,
  enqueuedResponseSchema,
  invitationPublicResponseSchema,
  invitationResponseSchema,
  memberParamsSchema,
  memberResponseSchema,
  meResponseSchema,
  messageResponseSchema,
  transferOwnershipBodySchema,
  updateMeBodySchema,
  updateMemberBodySchema,
  userResponseSchema,
  type MeResponse,
  type UpdateMeBody,
  type UserResponse,
} from '@brokia/shared';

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
