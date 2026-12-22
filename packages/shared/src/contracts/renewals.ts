// Contratos do módulo renewals (PRD, seções 8.11 e 9.12). A renovação aponta para a apólice
// anterior; a apólice nova é a gerada pela proposta de renovação (D-88).
import { z } from 'zod';
import { dateOnlySchema, hasSomeField, optionalNotesSchema } from './common.js';
import { proposalStatusSchema } from './proposals.js';
import { policyStatusSchema } from './policies.js';

// ---------- Enums ----------

export const RENEWAL_STATUSES = ['PENDING', 'IN_PROGRESS', 'RENEWED', 'LOST', 'CANCELLED'] as const;
export const renewalStatusSchema = z.enum(RENEWAL_STATUSES);
export type RenewalStatus = z.infer<typeof renewalStatusSchema>;

export const RENEWAL_STATUS_LABELS: Record<RenewalStatus, string> = {
  PENDING: 'Pendente',
  IN_PROGRESS: 'Em andamento',
  RENEWED: 'Renovada',
  LOST: 'Perdida',
  CANCELLED: 'Cancelada',
};

/** Renovação aberta: ainda aceita proposta, atribuição com aviso e "perdida". */
export const RENEWAL_OPEN_STATUSES: readonly RenewalStatus[] = ['PENDING', 'IN_PROGRESS'];

// ---------- Entradas ----------

/** Atribuição e observações. `assignedToUserId: null` remove o responsável. */
export const renewalUpdateBodySchema = z
  .object({
    assignedToUserId: z.string().min(1).max(64).nullable().optional(),
    notes: optionalNotesSchema,
  })
  .strict()
  .refine(hasSomeField, { message: 'Provide at least one field to change.' });
export type RenewalUpdateBody = z.infer<typeof renewalUpdateBodySchema>;

/**
 * Iniciar a proposta de renovação; sem `insurerId`, usa a seguradora da apólice anterior. O corpo é
 * opcional (sem corpo, o Fastify entrega `null`).
 */
export const renewalStartProposalBodySchema = z
  .object({ insurerId: z.uuid().optional() })
  .strict()
  .nullish()
  .transform((body) => body ?? {});
export type RenewalStartProposalBody = z.infer<typeof renewalStartProposalBodySchema>;

export const renewalLostBodySchema = z
  .object({ reason: z.string().trim().min(3).max(500) })
  .strict();
export type RenewalLostBody = z.infer<typeof renewalLostBodySchema>;

// ---------- Listagem ----------

export const RENEWAL_SORT_FIELDS = ['dueDate', 'createdAt'] as const;

export const renewalsFilterSchema = z.object({
  status: renewalStatusSchema.optional(),
  dueDateFrom: dateOnlySchema.optional(),
  dueDateTo: dateOnlySchema.optional(),
  assignedToUserId: z.string().min(1).max(64).optional(),
});
export type RenewalsFilter = z.infer<typeof renewalsFilterSchema>;

// ---------- Respostas ----------

const refSchema = z.object({ id: z.uuid(), name: z.string() });

export const renewalResponseSchema = z.object({
  id: z.uuid(),
  status: renewalStatusSchema,
  /** Fim da vigência da apólice anterior. */
  dueDate: z.iso.date(),
  /** Dias até `dueDate` (negativo depois do vencimento), em America/Sao_Paulo. */
  daysUntilDue: z.number().int(),
  previousPolicy: z.object({
    id: z.uuid(),
    policyNumber: z.string(),
    status: policyStatusSchema,
    startDate: z.iso.date(),
    endDate: z.iso.date(),
    netPremium: z.string(),
    totalPremium: z.string(),
    client: refSchema,
    insurer: refSchema,
    line: z.object({ id: z.uuid(), code: z.string(), name: z.string() }),
    agent: refSchema.nullable(),
    producer: refSchema.nullable(),
  }),
  assignedTo: z.object({ id: z.string(), name: z.string() }).nullable(),
  /** Proposta de renovação em andamento ou concluída. */
  proposal: z.object({ id: z.uuid(), number: z.string(), status: proposalStatusSchema }).nullable(),
  /** Apólice gerada pela proposta de renovação (status RENEWED). */
  newPolicy: z.object({ id: z.uuid(), policyNumber: z.string() }).nullable(),
  lostReason: z.string().nullable(),
  notes: z.string().nullable(),
  /** `null` = criada pelo job `renewals.scan`. */
  createdById: z.string().nullable(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type RenewalResponse = z.infer<typeof renewalResponseSchema>;
