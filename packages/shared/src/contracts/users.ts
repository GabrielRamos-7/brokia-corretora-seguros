// Contratos públicos do módulo users (PRD, seção 9.3). Usados pela API (validação/serialização)
// e pelo web (tipos e formulários).
import { z } from 'zod';
import { statements, TENANT_ROLES } from '../auth/permissions.js';
import { emailSchema, passwordSchema, personNameSchema } from './common.js';

export const tenantRoleSchema = z.enum(TENANT_ROLES);

export const userResponseSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  email: z.email(),
  emailVerified: z.boolean(),
  image: z.string().nullable(),
  createdAt: z.iso.datetime(),
});
export type UserResponse = z.infer<typeof userResponseSchema>;

export const brokerageStatusSchema = z.enum(['ACTIVE', 'SUSPENDED']);

export const meBrokerageSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  status: brokerageStatusSchema,
  role: tenantRoleSchema,
});

/** Mapa recurso → ações permitidas ao papel na corretora ativa (só para a interface). */
export const permissionMapSchema = z.object(
  Object.fromEntries(
    Object.entries(statements).map(([resource, actions]) => [
      resource,
      z.array(z.enum(actions as unknown as [string, ...string[]])).optional(),
    ]),
  ),
);

export const meResponseSchema = z.object({
  user: userResponseSchema,
  brokerage: z
    .object({
      id: z.uuid(),
      name: z.string(),
      legalName: z.string(),
      status: brokerageStatusSchema,
      plan: z.enum(['FREE', 'PRO', 'ENTERPRISE']),
    })
    .nullable(),
  role: tenantRoleSchema.nullable(),
  agentId: z.uuid().nullable(),
  producerId: z.uuid().nullable(),
  permissions: permissionMapSchema,
  isSuperadmin: z.boolean(),
  brokerages: z.array(meBrokerageSchema),
});
export type MeResponse = z.infer<typeof meResponseSchema>;

export const updateMeBodySchema = z
  .object({
    name: personNameSchema,
  })
  .strict();
export type UpdateMeBody = z.infer<typeof updateMeBodySchema>;

// --- Membros (PRD, seção 8.2) -------------------------------------------------------------

/** Papéis que podem ser atribuídos por convite ou alteração (owner só por transferência). */
export const ASSIGNABLE_ROLES = ['admin', 'manager', 'staff', 'agent', 'producer'] as const;
export const assignableRoleSchema = z.enum(ASSIGNABLE_ROLES);
export type AssignableRole = z.infer<typeof assignableRoleSchema>;

export const memberResponseSchema = z.object({
  id: z.uuid(),
  userId: z.uuid(),
  name: z.string(),
  email: z.email(),
  role: tenantRoleSchema,
  /** Agente ou produtor (Partner) vinculado ao usuário, quando o papel é agent ou producer. */
  partnerId: z.uuid().nullable(),
  createdAt: z.iso.datetime(),
});
export type MemberResponse = z.infer<typeof memberResponseSchema>;

export const membersFilterSchema = z.object({
  q: z.string().trim().max(120).optional(),
  role: tenantRoleSchema.optional(),
});

export const updateMemberBodySchema = z
  .object({
    role: assignableRoleSchema,
    /** Obrigatório para agent (Partner AGENT) e producer (Partner PRODUCER); proibido nos demais. */
    partnerId: z.uuid().optional(),
  })
  .strict();
export type UpdateMemberBody = z.infer<typeof updateMemberBodySchema>;

export const transferOwnershipBodySchema = z.object({ memberId: z.uuid() }).strict();
export type TransferOwnershipBody = z.infer<typeof transferOwnershipBodySchema>;

export const memberParamsSchema = z.object({ memberId: z.uuid() }).strict();

// --- Convites (PRD, seção 8.2) ------------------------------------------------------------

/** `expired` é derivado: pendente com validade vencida. */
export const INVITATION_STATUSES = ['pending', 'accepted', 'canceled', 'expired'] as const;
export const invitationStatusSchema = z.enum(INVITATION_STATUSES);
export type InvitationStatus = z.infer<typeof invitationStatusSchema>;

export const invitationResponseSchema = z.object({
  id: z.uuid(),
  email: z.email(),
  role: tenantRoleSchema,
  status: invitationStatusSchema,
  expiresAt: z.iso.datetime(),
  inviter: z.object({ id: z.uuid(), name: z.string() }),
  partnerId: z.uuid().nullable(),
  createdAt: z.iso.datetime(),
});
export type InvitationResponse = z.infer<typeof invitationResponseSchema>;

export const invitationsFilterSchema = z.object({ status: invitationStatusSchema.optional() });

export const createInvitationBodySchema = z
  .object({
    email: emailSchema,
    role: assignableRoleSchema,
    /** Obrigatório para agent (Partner AGENT) e producer (Partner PRODUCER); proibido nos demais. */
    partnerId: z.uuid().optional(),
  })
  .strict();
export type CreateInvitationBody = z.infer<typeof createInvitationBodySchema>;

export const invitationPublicResponseSchema = z.object({
  brokerageName: z.string(),
  /** E-mail mascarado (ex.: jo***@ex***.com). */
  email: z.string(),
  role: tenantRoleSchema,
  roleLabel: z.string(),
  expiresAt: z.iso.datetime(),
  hasAccount: z.boolean(),
});
export type InvitationPublicResponse = z.infer<typeof invitationPublicResponseSchema>;

export const acceptInvitationBodySchema = z
  .object({ name: personNameSchema, password: passwordSchema })
  .strict();
export type AcceptInvitationBody = z.infer<typeof acceptInvitationBodySchema>;

export const acceptExistingResponseSchema = z.object({ brokerageId: z.uuid() });

export const enqueuedResponseSchema = z.object({
  jobId: z.string(),
  status: z.literal('PENDING'),
});
