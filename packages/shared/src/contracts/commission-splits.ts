// Contratos dos repasses (PRD, seções 8.12 e 9.13). Um repasse por beneficiário (agente ou
// produtor da apólice) em cada comissão; agent e producer veem só os próprios.
import { z } from 'zod';
import {
  commissionKindSchema,
  commissionPolicyRefSchema,
  commissionSplitSummarySchema,
  commissionStatusSchema,
  splitStatusSchema,
} from './commissions.js';
import { dateOnlySchema, optionalText } from './common.js';
import { partnerKindSchema } from './partners.js';

// ---------- Entradas ----------

/** Pagar um repasse (C10): REGULAR exige a comissão liquidada; REVERSAL = valor descontado. */
export const splitPayBodySchema = z
  .object({
    paidAt: dateOnlySchema,
    reference: optionalText(100),
  })
  .strict();
export type SplitPayBody = z.infer<typeof splitPayBodySchema>;

/** Pagamento em lote (C11): 1 a 200 repasses do mesmo beneficiário, em uma transação. */
export const splitPayBatchBodySchema = z
  .object({
    ids: z
      .array(z.uuid())
      .min(1, 'Select at least one payout.')
      .max(200, 'Select at most 200 payouts.')
      .refine((ids) => new Set(ids).size === ids.length, {
        message: 'The same payout was provided more than once.',
      }),
    paidAt: dateOnlySchema,
    reference: optionalText(100),
  })
  .strict();
export type SplitPayBatchBody = z.infer<typeof splitPayBatchBodySchema>;

// ---------- Listagem ----------

export const SPLIT_SORT_FIELDS = ['competenceDate', 'createdAt', 'amount'] as const;

/** `from`/`to` filtram pela competência da comissão de origem. */
export const splitsFilterSchema = z.object({
  status: splitStatusSchema.optional(),
  kind: commissionKindSchema.optional(),
  partnerId: z.uuid().optional(),
  partnerKind: partnerKindSchema.optional(),
  policyId: z.uuid().optional(),
  from: dateOnlySchema.optional(),
  to: dateOnlySchema.optional(),
});
export type SplitsFilter = z.infer<typeof splitsFilterSchema>;

/** Totais do filtro inteiro (não só da página), calculados pela API (seção 8.12.4). */
export const splitTotalsSchema = z.object({
  /** Repasses pagos (os estornos descontados entram negativos). */
  paid: z.string(),
  /** REGULAR pendentes com a comissão liquidada: liberados para pagamento. */
  payable: z.string(),
  /** REGULAR pendentes com a comissão ainda pendente na seguradora. */
  awaitingInsurer: z.string(),
  /** REVERSAL pendentes: estornos a descontar (negativo). */
  reversalsToDeduct: z.string(),
  /** payable + reversalsToDeduct: saldo que pode ser pago agora. */
  balance: z.string(),
});
export type SplitTotals = z.infer<typeof splitTotalsSchema>;

// ---------- Respostas ----------

export const splitResponseSchema = commissionSplitSummarySchema.extend({
  commission: z.object({
    id: z.uuid(),
    kind: commissionKindSchema,
    status: commissionStatusSchema,
    amount: z.string(),
    ratePercent: z.string(),
    competenceDate: z.iso.date(),
    settledAt: z.iso.date().nullable(),
  }),
  policy: commissionPolicyRefSchema,
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type SplitResponse = z.infer<typeof splitResponseSchema>;

export const splitPageResponseSchema = z.object({
  data: z.array(splitResponseSchema),
  meta: z.object({
    page: z.number().int(),
    pageSize: z.number().int(),
    total: z.number().int(),
    totalPages: z.number().int(),
  }),
  totals: splitTotalsSchema,
});
export type SplitPageResponse = z.infer<typeof splitPageResponseSchema>;

export const splitPayBatchResponseSchema = z.object({
  paid: z.array(splitResponseSchema),
  /** Soma líquida do lote (estornos negativos incluídos). */
  total: z.string(),
});
export type SplitPayBatchResponse = z.infer<typeof splitPayBatchResponseSchema>;
