// Contratos do módulo commissions (PRD, seções 8.12 e 9.13). Comissões nascem no pagamento da
// parcela (REGULAR) ou no cancelamento/endosso de restituição (REVERSAL); nunca são criadas,
// editadas ou excluídas por rota (C13, C14).
import { z } from 'zod';
import { dateOnlySchema, optionalText } from './common.js';
import { partnerKindSchema } from './partners.js';

// ---------- Enums ----------

export const COMMISSION_KINDS = ['REGULAR', 'REVERSAL'] as const;
export const commissionKindSchema = z.enum(COMMISSION_KINDS);
export type CommissionKind = z.infer<typeof commissionKindSchema>;

export const COMMISSION_KIND_LABELS: Record<CommissionKind, string> = {
  REGULAR: 'Regular',
  REVERSAL: 'Estorno',
};

export const COMMISSION_STATUSES = ['PENDING', 'SETTLED', 'CANCELLED'] as const;
export const commissionStatusSchema = z.enum(COMMISSION_STATUSES);
export type CommissionStatus = z.infer<typeof commissionStatusSchema>;

export const COMMISSION_STATUS_LABELS: Record<CommissionStatus, string> = {
  PENDING: 'Pendente',
  SETTLED: 'Liquidada',
  CANCELLED: 'Cancelada',
};

/** Fato gerador da comissão, derivado do `sourceKey`. */
export const COMMISSION_SOURCES = ['INSTALLMENT', 'ENDORSEMENT', 'CANCELLATION'] as const;
export const commissionSourceSchema = z.enum(COMMISSION_SOURCES);
export type CommissionSource = z.infer<typeof commissionSourceSchema>;

export const COMMISSION_SOURCE_LABELS: Record<CommissionSource, string> = {
  INSTALLMENT: 'Parcela paga',
  ENDORSEMENT: 'Endosso de restituição',
  CANCELLATION: 'Cancelamento da apólice',
};

// ---------- Entradas ----------

/** Liquidar (C9): recebida da seguradora (REGULAR) ou debitada por ela (REVERSAL). */
export const commissionSettleBodySchema = z
  .object({
    settledAt: dateOnlySchema,
    reference: optionalText(100),
  })
  .strict();
export type CommissionSettleBody = z.infer<typeof commissionSettleBodySchema>;

// ---------- Listagem e resumo ----------

export const COMMISSION_SORT_FIELDS = ['competenceDate', 'createdAt', 'amount'] as const;

export const commissionsFilterSchema = z.object({
  status: commissionStatusSchema.optional(),
  kind: commissionKindSchema.optional(),
  insurerId: z.uuid().optional(),
  policyId: z.uuid().optional(),
  producerId: z.uuid().optional(),
  agentId: z.uuid().optional(),
  competenceFrom: dateOnlySchema.optional(),
  competenceTo: dateOnlySchema.optional(),
});
export type CommissionsFilter = z.infer<typeof commissionsFilterSchema>;

export const commissionsSummaryQuerySchema = z.object({
  competenceFrom: dateOnlySchema.optional(),
  competenceTo: dateOnlySchema.optional(),
});
export type CommissionsSummaryQuery = z.infer<typeof commissionsSummaryQuerySchema>;

/**
 * Totais da corretora no período de competência (seção 8.12.4). `expected` (C15) não é persistido:
 * soma de `round2(netAmount × taxa)` das parcelas PENDING/OVERDUE com vencimento no período.
 */
export const commissionsSummaryResponseSchema = z.object({
  /** REGULAR liquidadas (recebidas da seguradora). */
  received: z.string(),
  /** REGULAR pendentes (a receber). */
  receivable: z.string(),
  /** REVERSAL pendentes e liquidadas (valor negativo). */
  reversals: z.string(),
  /** received + receivable + reversals. */
  net: z.string(),
  /** Comissão prevista das parcelas em aberto (C15). */
  expected: z.string(),
});
export type CommissionsSummaryResponse = z.infer<typeof commissionsSummaryResponseSchema>;

// ---------- Respostas ----------

const refSchema = z.object({ id: z.uuid(), name: z.string() });

/** Apólice de origem com seguradora, ramo, agente e produtor (sem cópias na comissão; D-90). */
export const commissionPolicyRefSchema = z.object({
  id: z.uuid(),
  policyNumber: z.string(),
  client: refSchema,
  insurer: refSchema,
  line: z.object({ id: z.uuid(), code: z.string(), name: z.string() }),
  agent: refSchema.nullable(),
  producer: refSchema.nullable(),
});

export const SPLIT_STATUSES = ['PENDING', 'PAID', 'REVERSED'] as const;
export const splitStatusSchema = z.enum(SPLIT_STATUSES);
export type SplitStatus = z.infer<typeof splitStatusSchema>;

export const SPLIT_STATUS_LABELS: Record<SplitStatus, string> = {
  PENDING: 'Pendente',
  PAID: 'Pago',
  REVERSED: 'Estornado',
};

/** Repasse dentro da comissão (sem repetir a comissão). */
export const commissionSplitSummarySchema = z.object({
  id: z.uuid(),
  partner: z.object({ id: z.uuid(), name: z.string(), kind: partnerKindSchema }),
  kind: commissionKindSchema,
  sharePercent: z.string(),
  amount: z.string(),
  status: splitStatusSchema,
  paidAt: z.iso.date().nullable(),
  paymentReference: z.string().nullable(),
  reversedAt: z.iso.datetime().nullable(),
  reversalReason: z.string().nullable(),
});
export type CommissionSplitSummary = z.infer<typeof commissionSplitSummarySchema>;

export const commissionResponseSchema = z.object({
  id: z.uuid(),
  kind: commissionKindSchema,
  status: commissionStatusSchema,
  source: commissionSourceSchema,
  policy: commissionPolicyRefSchema,
  installment: z.object({ id: z.uuid(), label: z.string() }).nullable(),
  endorsement: z.object({ id: z.uuid(), number: z.number().int() }).nullable(),
  /** Prêmio líquido base (negativo no estorno). */
  baseAmount: z.string(),
  /** Taxa congelada da apólice usada no cálculo (C3). */
  ratePercent: z.string(),
  /** Valor da comissão (negativo no estorno). */
  amount: z.string(),
  /** Soma dos repasses não estornados. */
  splitsAmount: z.string(),
  /** amount − splitsAmount: o que fica com a corretora. */
  retainedAmount: z.string(),
  competenceDate: z.iso.date(),
  settledAt: z.iso.date().nullable(),
  settlementReference: z.string().nullable(),
  cancelledAt: z.iso.datetime().nullable(),
  cancelReason: z.string().nullable(),
  splits: z.array(commissionSplitSummarySchema),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type CommissionResponse = z.infer<typeof commissionResponseSchema>;
