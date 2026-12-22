// Contratos do módulo claims (PRD, seções 8.10 e 9.11). Um sinistro SEMPRE se refere a um item
// coberto de uma apólice e nunca é excluído.
import { z } from 'zod';
import { aiSummaryResponseSchema } from './clients.js';
import { dateOnlySchema, hasSomeField, optionalText } from './common.js';
import { moneyStringSchema } from './coverages.js';
import { positiveMoneySchema } from './proposals.js';
import { coveredItemTypeSchema } from '../covered-item-details.js';

// ---------- Enums ----------

export const CLAIM_STATUSES = [
  'REPORTED',
  'UNDER_ANALYSIS',
  'PENDING_DOCUMENTS',
  'APPROVED',
  'DENIED',
  'PAID',
  'CLOSED',
  'WITHDRAWN',
] as const;
export const claimStatusSchema = z.enum(CLAIM_STATUSES);
export type ClaimStatus = z.infer<typeof claimStatusSchema>;

export const CLAIM_STATUS_LABELS: Record<ClaimStatus, string> = {
  REPORTED: 'Comunicado',
  UNDER_ANALYSIS: 'Em regulação',
  PENDING_DOCUMENTS: 'Documentos pendentes',
  APPROVED: 'Aprovado',
  DENIED: 'Negado',
  PAID: 'Indenizado',
  CLOSED: 'Encerrado',
  WITHDRAWN: 'Desistência',
};

/** Máquina de estados (PRD, seção 8.10). Útil para o frontend mostrar só os botões possíveis. */
export const CLAIM_TRANSITIONS: Record<ClaimStatus, readonly ClaimStatus[]> = {
  REPORTED: ['UNDER_ANALYSIS', 'WITHDRAWN'],
  UNDER_ANALYSIS: ['PENDING_DOCUMENTS', 'APPROVED', 'DENIED', 'WITHDRAWN'],
  PENDING_DOCUMENTS: ['UNDER_ANALYSIS', 'WITHDRAWN'],
  APPROVED: ['PAID'],
  DENIED: ['CLOSED'],
  PAID: ['CLOSED'],
  CLOSED: [],
  WITHDRAWN: [],
};

/** Status finais: o sinistro não aceita mais edição nem transição. */
export const CLAIM_FINAL_STATUSES: readonly ClaimStatus[] = ['CLOSED', 'WITHDRAWN'];

// ---------- Entradas ----------

const noteSchema = z.string().trim().min(1, 'Write the note.').max(5000);
const optionalNote = noteSchema.optional();

const editableFields = {
  description: z.string().trim().min(3).max(5000),
  location: optionalText(200),
  claimedAmount: positiveMoneySchema.nullable().optional(),
  insurerClaimNumber: optionalText(60),
};

/** Abertura. `reportedDate` ausente = hoje. `clientId` vem da apólice. */
export const claimCreateBodySchema = z
  .object({
    policyId: z.uuid(),
    policyItemId: z.uuid(),
    occurrenceDate: dateOnlySchema,
    reportedDate: dateOnlySchema.optional(),
    ...editableFields,
  })
  .strict();
export type ClaimCreateBody = z.infer<typeof claimCreateBodySchema>;

/** Edição de sinistro em andamento. As datas passam pelas mesmas validações da abertura. */
export const claimUpdateBodySchema = z
  .object({
    ...editableFields,
    description: editableFields.description.optional(),
    occurrenceDate: dateOnlySchema.optional(),
    reportedDate: dateOnlySchema.optional(),
  })
  .strict()
  .refine(hasSomeField, { message: 'Provide at least one field to change.' });
export type ClaimUpdateBody = z.infer<typeof claimUpdateBodySchema>;

/** Transição de status com os valores exigidos por cada destino (PRD, seção 8.10). */
export const claimStatusBodySchema = z.discriminatedUnion('status', [
  z.object({ status: z.literal('UNDER_ANALYSIS'), note: optionalNote }).strict(),
  z.object({ status: z.literal('PENDING_DOCUMENTS'), note: optionalNote }).strict(),
  z
    .object({
      status: z.literal('APPROVED'),
      approvedAmount: positiveMoneySchema,
      deductibleAmount: moneyStringSchema.nullable().optional(),
      note: optionalNote,
    })
    .strict(),
  z
    .object({
      status: z.literal('DENIED'),
      deniedReason: z.string().trim().min(3).max(500),
      note: optionalNote,
    })
    .strict(),
  z
    .object({
      status: z.literal('PAID'),
      paidAmount: positiveMoneySchema,
      paidDate: dateOnlySchema,
      note: optionalNote,
    })
    .strict(),
  z.object({ status: z.literal('CLOSED'), note: optionalNote }).strict(),
  z.object({ status: z.literal('WITHDRAWN'), note: noteSchema }).strict(),
]);
export type ClaimStatusBody = z.infer<typeof claimStatusBodySchema>;

export const claimNoteBodySchema = z.object({ note: noteSchema }).strict();
export type ClaimNoteBody = z.infer<typeof claimNoteBodySchema>;

// ---------- Listagem ----------

export const CLAIM_SORT_FIELDS = ['createdAt', 'number', 'occurrenceDate'] as const;

export const claimsFilterSchema = z.object({
  q: z.string().trim().min(1).max(100).optional(),
  status: claimStatusSchema.optional(),
  policyId: z.uuid().optional(),
  clientId: z.uuid().optional(),
  occurrenceDateFrom: dateOnlySchema.optional(),
  occurrenceDateTo: dateOnlySchema.optional(),
});
export type ClaimsFilter = z.infer<typeof claimsFilterSchema>;

// ---------- Respostas ----------

const refSchema = z.object({ id: z.uuid(), name: z.string() });

export const claimListItemSchema = z.object({
  id: z.uuid(),
  number: z.string(),
  insurerClaimNumber: z.string().nullable(),
  status: claimStatusSchema,
  policy: z.object({ id: z.uuid(), policyNumber: z.string() }),
  client: refSchema,
  policyItem: z.object({
    id: z.uuid(),
    coveredItem: z.object({
      id: z.uuid(),
      type: coveredItemTypeSchema,
      description: z.string(),
      identifier: z.string().nullable(),
    }),
  }),
  occurrenceDate: z.iso.date(),
  reportedDate: z.iso.date(),
  claimedAmount: z.string().nullable(),
  approvedAmount: z.string().nullable(),
  paidAmount: z.string().nullable(),
  createdAt: z.iso.datetime(),
});
export type ClaimListItem = z.infer<typeof claimListItemSchema>;

export const claimHistoryResponseSchema = z.object({
  id: z.uuid(),
  fromStatus: claimStatusSchema.nullable(),
  toStatus: claimStatusSchema.nullable(),
  note: z.string().nullable(),
  /** Autor; `null` em registros do sistema ou de usuário removido. */
  user: z.object({ id: z.string(), name: z.string() }).nullable(),
  createdAt: z.iso.datetime(),
});
export type ClaimHistoryResponse = z.infer<typeof claimHistoryResponseSchema>;

export const claimResponseSchema = claimListItemSchema.extend({
  insurer: refSchema,
  line: z.object({ id: z.uuid(), code: z.string(), name: z.string() }),
  description: z.string(),
  location: z.string().nullable(),
  deductibleAmount: z.string().nullable(),
  paidDate: z.iso.date().nullable(),
  deniedReason: z.string().nullable(),
  closedAt: z.iso.datetime().nullable(),
  /** Mais recente primeiro. */
  history: z.array(claimHistoryResponseSchema),
  aiSummary: aiSummaryResponseSchema.nullable(),
  createdById: z.string().nullable(),
  updatedAt: z.iso.datetime(),
});
export type ClaimResponse = z.infer<typeof claimResponseSchema>;
