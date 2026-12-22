// Contratos do módulo policies (PRD, seções 8.8 e 9.9). Apólices nascem só da proposta aprovada
// (POST /proposals/:id/policy) e nunca são excluídas.
import { z } from 'zod';
import { aiSummaryResponseSchema } from './clients.js';
import { dateOnlySchema, optionalNotesSchema } from './common.js';
import { coverageSelectionSchema, moneyStringSchema } from './coverages.js';
import { paymentMethodSchema } from './proposals.js';
import { coveredItemTypeSchema } from '../covered-item-details.js';

export const POLICY_STATUSES = ['ACTIVE', 'EXPIRED', 'CANCELLED', 'RENEWED'] as const;
export const policyStatusSchema = z.enum(POLICY_STATUSES);
export type PolicyStatus = z.infer<typeof policyStatusSchema>;

export const POLICY_STATUS_LABELS: Record<PolicyStatus, string> = {
  ACTIVE: 'Vigente',
  EXPIRED: 'Vencida',
  CANCELLED: 'Cancelada',
  RENEWED: 'Renovada',
};

export const POLICY_ITEM_STATUSES = ['ACTIVE', 'EXCLUDED'] as const;
export const policyItemStatusSchema = z.enum(POLICY_ITEM_STATUSES);

// ---------- Entradas ----------

/** Gerar apólice: número da seguradora (1 a 40 caracteres, sem espaços nas pontas) e emissão. */
export const createPolicyFromProposalBodySchema = z
  .object({
    policyNumber: z.string().trim().min(1, 'Provide the policy number.').max(40),
    issueDate: dateOnlySchema,
  })
  .strict();
export type CreatePolicyFromProposalBody = z.infer<typeof createPolicyFromProposalBodySchema>;

export const policyUpdateBodySchema = z.object({ notes: optionalNotesSchema }).strict();
export type PolicyUpdateBody = z.infer<typeof policyUpdateBodySchema>;

export const policyCancelBodySchema = z
  .object({
    cancellationDate: dateOnlySchema,
    reason: z.string().trim().min(3).max(500),
    /** Prêmio líquido restituído pela seguradora (do extrato); 0 quando não há restituição. */
    refundNetPremium: moneyStringSchema,
  })
  .strict();
export type PolicyCancelBody = z.infer<typeof policyCancelBodySchema>;

// ---------- Listagem ----------

export const POLICY_SORT_FIELDS = [
  'createdAt',
  'policyNumber',
  'startDate',
  'endDate',
  'totalPremium',
] as const;

export const policiesFilterSchema = z.object({
  q: z.string().trim().min(1).max(100).optional(),
  status: policyStatusSchema.optional(),
  clientId: z.uuid().optional(),
  insurerId: z.uuid().optional(),
  lineId: z.uuid().optional(),
  producerId: z.uuid().optional(),
  agentId: z.uuid().optional(),
  endDateFrom: dateOnlySchema.optional(),
  endDateTo: dateOnlySchema.optional(),
});
export type PoliciesFilter = z.infer<typeof policiesFilterSchema>;

// ---------- Respostas ----------

const refSchema = z.object({ id: z.uuid(), name: z.string() });
const policyRefSchema = z.object({ id: z.uuid(), policyNumber: z.string() });

export const policyListItemSchema = z.object({
  id: z.uuid(),
  policyNumber: z.string(),
  status: policyStatusSchema,
  client: z.object({ id: z.uuid(), name: z.string(), document: z.string() }),
  insurer: refSchema,
  line: z.object({ id: z.uuid(), code: z.string(), name: z.string() }),
  agent: refSchema.nullable(),
  producer: refSchema.nullable(),
  issueDate: z.iso.date(),
  startDate: z.iso.date(),
  endDate: z.iso.date(),
  netPremium: z.string(),
  totalPremium: z.string(),
  installmentsCount: z.number().int(),
  createdAt: z.iso.datetime(),
});
export type PolicyListItem = z.infer<typeof policyListItemSchema>;

export const policyItemResponseSchema = z.object({
  id: z.uuid(),
  coveredItem: z.object({
    id: z.uuid(),
    type: coveredItemTypeSchema,
    description: z.string(),
    identifier: z.string().nullable(),
  }),
  status: policyItemStatusSchema,
  coverages: z.array(coverageSelectionSchema),
  includedAt: z.iso.date(),
  excludedAt: z.iso.date().nullable(),
  includedByEndorsementId: z.uuid().nullable(),
  excludedByEndorsementId: z.uuid().nullable(),
});
export type PolicyItemResponse = z.infer<typeof policyItemResponseSchema>;

export const policyResponseSchema = policyListItemSchema.extend({
  proposal: z.object({ id: z.uuid(), number: z.string() }),
  policyFee: z.string(),
  iofAmount: z.string(),
  /** Prêmio líquido somado aos endossos emitidos (positivos e negativos). */
  currentNetPremium: z.string(),
  paymentMethod: paymentMethodSchema,
  commissionRatePercent: z.string(),
  agentSharePercent: z.string(),
  producerSharePercent: z.string(),
  cancellationDate: z.iso.date().nullable(),
  cancellationReason: z.string().nullable(),
  refundNetPremium: z.string().nullable(),
  cancelledAt: z.iso.datetime().nullable(),
  notes: z.string().nullable(),
  items: z.array(policyItemResponseSchema),
  /** Renovação desta apólice e a apólice nova, quando já emitida (D-88). */
  renewal: z
    .object({
      id: z.uuid(),
      status: z.enum(['PENDING', 'IN_PROGRESS', 'RENEWED', 'LOST', 'CANCELLED']),
      dueDate: z.iso.date(),
      newPolicy: policyRefSchema.nullable(),
    })
    .nullable(),
  /** Apólice renovada por esta (quando ela veio de uma proposta de renovação). */
  previousPolicy: policyRefSchema.nullable(),
  aiSummary: aiSummaryResponseSchema.nullable(),
  createdById: z.string().nullable(),
  updatedAt: z.iso.datetime(),
});
export type PolicyResponse = z.infer<typeof policyResponseSchema>;
