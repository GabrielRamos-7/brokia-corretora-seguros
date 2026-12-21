// Contratos públicos do módulo users (PRD, seção 9.3). Usados pela API (validação/serialização)
// e pelo web (tipos e formulários).
import { z } from 'zod';
import { statements, TENANT_ROLES } from '../auth/permissions.js';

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
    name: z.string().trim().min(2).max(120),
  })
  .strict();
export type UpdateMeBody = z.infer<typeof updateMeBodySchema>;
