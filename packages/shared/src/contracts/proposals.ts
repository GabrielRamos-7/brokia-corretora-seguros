// Contratos do módulo proposals (PRD, seções 8.7 e 9.8). Valores em dinheiro e percentuais são
// strings decimais; IOF e prêmio total são SEMPRE calculados pela API (POST /proposals/calculate).
import { z } from 'zod';
import { aiSummaryResponseSchema } from './clients.js';
import {
  dateOnlySchema,
  hasSomeField,
  optionalNotesSchema,
  optionalText,
  percentSchema,
} from './common.js';
import { coverageSelectionSchema, moneyStringSchema } from './coverages.js';
import { coveredItemTypeSchema } from '../covered-item-details.js';

// ---------- Enums ----------

export const PROPOSAL_STATUSES = [
  'DRAFT',
  'SENT',
  'UNDER_ANALYSIS',
  'APPROVED',
  'REJECTED',
  'CANCELLED',
  'EXPIRED',
  'CONVERTED',
] as const;
export const proposalStatusSchema = z.enum(PROPOSAL_STATUSES);
export type ProposalStatus = z.infer<typeof proposalStatusSchema>;

export const PROPOSAL_STATUS_LABELS: Record<ProposalStatus, string> = {
  DRAFT: 'Rascunho',
  SENT: 'Enviada',
  UNDER_ANALYSIS: 'Em análise',
  APPROVED: 'Aprovada',
  REJECTED: 'Recusada',
  CANCELLED: 'Cancelada',
  EXPIRED: 'Expirada',
  CONVERTED: 'Convertida em apólice',
};

export const PAYMENT_METHODS = ['BANK_SLIP', 'CREDIT_CARD', 'DEBIT_ACCOUNT', 'PIX'] as const;
export const paymentMethodSchema = z.enum(PAYMENT_METHODS);
export type PaymentMethod = z.infer<typeof paymentMethodSchema>;

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  BANK_SLIP: 'Boleto',
  CREDIT_CARD: 'Cartão de crédito',
  DEBIT_ACCOUNT: 'Débito em conta',
  PIX: 'Pix',
};

/**
 * Transições manuais de status (PRD, seção 8.7.2). `EXPIRED` vem do job diário e `CONVERTED` da
 * geração da apólice. Útil para o frontend mostrar só os botões possíveis (a API decide).
 */
export const PROPOSAL_TRANSITIONS: Record<ProposalStatus, readonly ProposalStatus[]> = {
  DRAFT: ['SENT', 'CANCELLED'],
  SENT: ['UNDER_ANALYSIS', 'APPROVED', 'REJECTED', 'CANCELLED'],
  UNDER_ANALYSIS: ['APPROVED', 'REJECTED', 'CANCELLED'],
  APPROVED: ['CANCELLED'],
  REJECTED: [],
  CANCELLED: [],
  EXPIRED: [],
  CONVERTED: [],
};

// ---------- Peças ----------

/** Valor monetário maior que zero. */
export const positiveMoneySchema = moneyStringSchema.refine((value) => Number(value) > 0, {
  message: 'The amount must be greater than zero.',
});

export const installmentsCountSchema = z.coerce
  .number()
  .int()
  .min(1, 'Use 1 to 12 installments.')
  .max(12, 'Use 1 to 12 installments.');

const reasonSchema = z.string().trim().min(3).max(500);

/** Cobertura escolhida para um item: o snapshot (código, nome, básica) é montado pela API. */
export const proposalCoverageInputSchema = z
  .object({
    coverageId: z.uuid(),
    insuredAmount: positiveMoneySchema,
    deductibleAmount: moneyStringSchema.nullable().optional(),
    premiumAmount: moneyStringSchema.nullable().optional(),
  })
  .strict();
export type ProposalCoverageInput = z.infer<typeof proposalCoverageInputSchema>;

export const proposalCoverageInputListSchema = z
  .array(proposalCoverageInputSchema)
  .min(1, 'Select at least one coverage.')
  .max(100)
  .refine((items) => new Set(items.map((item) => item.coverageId)).size === items.length, {
    message: 'The same coverage was provided more than once.',
  });

const itemNotesSchema = optionalText(1000);

export const proposalItemCreateBodySchema = z
  .object({
    coveredItemId: z.uuid(),
    coverages: proposalCoverageInputListSchema,
    notes: itemNotesSchema,
  })
  .strict();
export type ProposalItemCreateBody = z.infer<typeof proposalItemCreateBodySchema>;

export const proposalItemUpdateBodySchema = z
  .object({
    coverages: proposalCoverageInputListSchema,
    notes: itemNotesSchema,
  })
  .strict();
export type ProposalItemUpdateBody = z.infer<typeof proposalItemUpdateBodySchema>;

// ---------- Cálculo ----------

/** Campos que entram no cálculo de IOF, total e parcelas. */
const pricingFields = {
  netPremium: positiveMoneySchema,
  policyFee: moneyStringSchema.default('0'),
  installmentsCount: installmentsCountSchema,
  firstDueDate: dateOnlySchema,
};

export const proposalCalculateBodySchema = z
  .object({ lineId: z.uuid(), ...pricingFields })
  .strict();
export type ProposalCalculateBody = z.infer<typeof proposalCalculateBodySchema>;

export const installmentPlanItemSchema = z.object({
  sequence: z.number().int(),
  dueDate: z.iso.date(),
  amount: z.string(),
  netAmount: z.string(),
});
export type InstallmentPlanItem = z.infer<typeof installmentPlanItemSchema>;

export const proposalCalculateResponseSchema = z.object({
  iofRatePercent: z.string(),
  iofAmount: z.string(),
  totalPremium: z.string(),
  installments: z.array(installmentPlanItemSchema),
});
export type ProposalCalculateResponse = z.infer<typeof proposalCalculateResponseSchema>;

// ---------- Criação e edição ----------

/**
 * Percentuais da proposta. Ausentes = padrão (comissão da seguradora, repasse do agente e do
 * produtor). Enviados valem como estão.
 */
const percentFields = {
  commissionRatePercent: percentSchema(0.01, 'The commission must be between 0.01% and 100%.'),
  agentSharePercent: percentSchema(0, 'The agent share must be between 0% and 100%.'),
  producerSharePercent: percentSchema(0, 'The producer share must be between 0% and 100%.'),
};

const insurerProposalNumberSchema = optionalText(60);

/**
 * Criação. `producerId` ausente usa o produtor responsável pelo cliente; `null` = sem produtor.
 * `brokerageId`, `renewalId`, `status`, IOF e total nunca são aceitos (schema estrito).
 */
export const proposalCreateBodySchema = z
  .object({
    clientId: z.uuid(),
    insurerId: z.uuid(),
    lineId: z.uuid(),
    producerId: z.uuid().nullable().optional(),
    agentId: z.uuid().nullable().optional(),
    dealId: z.uuid().nullable().optional(),
    insurerProposalNumber: insurerProposalNumberSchema,
    startDate: dateOnlySchema,
    endDate: dateOnlySchema,
    validUntil: dateOnlySchema.nullable().optional(),
    ...pricingFields,
    paymentMethod: paymentMethodSchema,
    commissionRatePercent: percentFields.commissionRatePercent.optional(),
    agentSharePercent: percentFields.agentSharePercent.optional(),
    producerSharePercent: percentFields.producerSharePercent.optional(),
    notes: optionalNotesSchema,
    items: z
      .array(proposalItemCreateBodySchema)
      .max(100)
      .refine((items) => new Set(items.map((item) => item.coveredItemId)).size === items.length, {
        message: 'The same covered item was provided more than once.',
      })
      .optional(),
  })
  .strict();
export type ProposalCreateBody = z.infer<typeof proposalCreateBodySchema>;
export type ProposalCreateInput = z.input<typeof proposalCreateBodySchema>;

/** Edição (só em rascunho). Itens têm rotas próprias. */
export const proposalUpdateBodySchema = z
  .object({
    clientId: z.uuid().optional(),
    insurerId: z.uuid().optional(),
    lineId: z.uuid().optional(),
    producerId: z.uuid().nullable().optional(),
    agentId: z.uuid().nullable().optional(),
    insurerProposalNumber: insurerProposalNumberSchema,
    startDate: dateOnlySchema.optional(),
    endDate: dateOnlySchema.optional(),
    validUntil: dateOnlySchema.nullable().optional(),
    netPremium: pricingFields.netPremium.optional(),
    policyFee: moneyStringSchema.optional(),
    installmentsCount: installmentsCountSchema.optional(),
    firstDueDate: dateOnlySchema.optional(),
    paymentMethod: paymentMethodSchema.optional(),
    commissionRatePercent: percentFields.commissionRatePercent.optional(),
    agentSharePercent: percentFields.agentSharePercent.optional(),
    producerSharePercent: percentFields.producerSharePercent.optional(),
    notes: optionalNotesSchema,
  })
  .strict()
  .refine(hasSomeField, { message: 'Provide at least one field to change.' });
export type ProposalUpdateBody = z.infer<typeof proposalUpdateBodySchema>;

// ---------- Status ----------

export const proposalStatusBodySchema = z.discriminatedUnion('status', [
  z.object({ status: z.literal('SENT') }).strict(),
  z.object({ status: z.literal('UNDER_ANALYSIS') }).strict(),
  z
    .object({ status: z.literal('APPROVED'), insurerProposalNumber: insurerProposalNumberSchema })
    .strict(),
  z.object({ status: z.literal('REJECTED'), reason: reasonSchema }).strict(),
  z.object({ status: z.literal('CANCELLED'), reason: reasonSchema }).strict(),
]);
export type ProposalStatusBody = z.infer<typeof proposalStatusBodySchema>;

// ---------- Listagem ----------

export const PROPOSAL_SORT_FIELDS = ['createdAt', 'number', 'startDate', 'totalPremium'] as const;

export const proposalsFilterSchema = z.object({
  q: z.string().trim().min(1).max(100).optional(),
  status: proposalStatusSchema.optional(),
  clientId: z.uuid().optional(),
  insurerId: z.uuid().optional(),
  lineId: z.uuid().optional(),
  producerId: z.uuid().optional(),
  agentId: z.uuid().optional(),
  startDateFrom: dateOnlySchema.optional(),
  startDateTo: dateOnlySchema.optional(),
});
export type ProposalsFilter = z.infer<typeof proposalsFilterSchema>;

// ---------- Respostas ----------

const refSchema = z.object({ id: z.uuid(), name: z.string() });

export const proposalListItemSchema = z.object({
  id: z.uuid(),
  number: z.string(),
  status: proposalStatusSchema,
  client: z.object({ id: z.uuid(), name: z.string(), document: z.string() }),
  insurer: refSchema,
  line: z.object({ id: z.uuid(), code: z.string(), name: z.string() }),
  agent: refSchema.nullable(),
  producer: refSchema.nullable(),
  insurerProposalNumber: z.string().nullable(),
  startDate: z.iso.date(),
  endDate: z.iso.date(),
  validUntil: z.iso.date().nullable(),
  netPremium: z.string(),
  totalPremium: z.string(),
  installmentsCount: z.number().int(),
  itemsCount: z.number().int(),
  policyId: z.uuid().nullable(),
  createdAt: z.iso.datetime(),
});
export type ProposalListItem = z.infer<typeof proposalListItemSchema>;

export const proposalItemResponseSchema = z.object({
  id: z.uuid(),
  coveredItem: z.object({
    id: z.uuid(),
    type: coveredItemTypeSchema,
    description: z.string(),
    identifier: z.string().nullable(),
    status: z.enum(['ACTIVE', 'INACTIVE']),
  }),
  coverages: z.array(coverageSelectionSchema),
  notes: z.string().nullable(),
});
export type ProposalItemResponse = z.infer<typeof proposalItemResponseSchema>;

export const proposalResponseSchema = proposalListItemSchema.extend({
  dealId: z.uuid().nullable(),
  renewalId: z.uuid().nullable(),
  policyFee: z.string(),
  iofAmount: z.string(),
  firstDueDate: z.iso.date(),
  paymentMethod: paymentMethodSchema,
  commissionRatePercent: z.string(),
  agentSharePercent: z.string(),
  producerSharePercent: z.string(),
  sentAt: z.iso.datetime().nullable(),
  decidedAt: z.iso.datetime().nullable(),
  rejectionReason: z.string().nullable(),
  cancellationReason: z.string().nullable(),
  notes: z.string().nullable(),
  createdById: z.string().nullable(),
  items: z.array(proposalItemResponseSchema),
  aiSummary: aiSummaryResponseSchema.nullable(),
  updatedAt: z.iso.datetime(),
});
export type ProposalResponse = z.infer<typeof proposalResponseSchema>;
