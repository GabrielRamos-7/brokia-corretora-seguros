// Contratos do log de auditoria da corretora (PRD, seções 8.20 e 9.3).
import { z } from 'zod';
import { dateOnlySchema } from './common.js';

export const auditLogResponseSchema = z.object({
  id: z.uuid(),
  actorType: z.enum(['user', 'system', 'superadmin']),
  actor: z.object({ id: z.string(), name: z.string(), email: z.string() }).nullable(),
  action: z.string(),
  entityType: z.string(),
  entityId: z.string().nullable(),
  /** `{ before, after }` só com os campos alterados (segredos nunca são gravados). */
  changes: z.unknown().nullable(),
  ip: z.string().nullable(),
  userAgent: z.string().nullable(),
  requestId: z.string().nullable(),
  createdAt: z.iso.datetime(),
});
export type AuditLogResponse = z.infer<typeof auditLogResponseSchema>;

export const auditLogsFilterSchema = z
  .object({
    action: z.string().trim().max(100).optional(),
    entityType: z.string().trim().max(60).optional(),
    entityId: z.string().trim().max(60).optional(),
    actorUserId: z.uuid().optional(),
    from: dateOnlySchema.optional(),
    to: dateOnlySchema.optional(),
  })
  .refine((q) => !q.from || !q.to || q.from <= q.to, {
    message: 'A data inicial deve ser anterior ou igual à final.',
    path: ['from'],
  });
export type AuditLogsFilter = z.infer<typeof auditLogsFilterSchema>;
