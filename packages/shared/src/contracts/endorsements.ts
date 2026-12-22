// Contratos do módulo endorsements (PRD, seções 8.9 e 9.10). Endossos nunca são excluídos: terminam
// em ISSUED, REJECTED ou CANCELLED. IOF e total do endosso são SEMPRE calculados pela API.
import { z } from 'zod';
import { dateOnlySchema } from './common.js';
import {
  installmentsCountSchema,
  proposalCoverageInputListSchema,
  proposalCoverageInputSchema,
} from './proposals.js';
import { policyStatusSchema } from './policies.js';

// ---------- Enums ----------

export const ENDORSEMENT_TYPES = [
  'CADASTRAL',
  'ITEM_INCLUSION',
  'ITEM_EXCLUSION',
  'COVERAGE_CHANGE',
  'PREMIUM_ADJUSTMENT',
] as const;
export const endorsementTypeSchema = z.enum(ENDORSEMENT_TYPES);
export type EndorsementType = z.infer<typeof endorsementTypeSchema>;

export const ENDORSEMENT_TYPE_LABELS: Record<EndorsementType, string> = {
  CADASTRAL: 'Cadastral',
  ITEM_INCLUSION: 'Inclusão de item',
  ITEM_EXCLUSION: 'Exclusão de item',
  COVERAGE_CHANGE: 'Alteração de coberturas',
  PREMIUM_ADJUSTMENT: 'Ajuste de prêmio',
};

export const ENDORSEMENT_STATUSES = [
  'DRAFT',
  'REQUESTED',
  'ISSUED',
  'REJECTED',
  'CANCELLED',
] as const;
export const endorsementStatusSchema = z.enum(ENDORSEMENT_STATUSES);
export type EndorsementStatus = z.infer<typeof endorsementStatusSchema>;

export const ENDORSEMENT_STATUS_LABELS: Record<EndorsementStatus, string> = {
  DRAFT: 'Rascunho',
  REQUESTED: 'Solicitado',
  ISSUED: 'Emitido',
  REJECTED: 'Recusado',
  CANCELLED: 'Cancelado',
};

/**
 * Transições manuais por `POST /endorsements/:id/status` (PRD, seção 8.9). `ISSUED` tem rota
 * própria (`/issue`), a partir de `DRAFT` ou `REQUESTED`. Útil para o frontend mostrar os botões.
 */
export const ENDORSEMENT_TRANSITIONS: Record<EndorsementStatus, readonly EndorsementStatus[]> = {
  DRAFT: ['REQUESTED', 'ISSUED', 'REJECTED', 'CANCELLED'],
  REQUESTED: ['ISSUED', 'REJECTED', 'CANCELLED'],
  ISSUED: [],
  REJECTED: [],
  CANCELLED: [],
};

// ---------- Peças ----------

/** Valor monetário com sinal (`"-150.00"`): positivo cobra, negativo restitui. */
export const signedMoneyStringSchema = z
  .string()
  .trim()
  .regex(/^-?\d{1,12}(\.\d{1,2})?$/, 'Provide a valid amount with up to 2 decimal places.');

const reasonSchema = z.string().trim().min(3).max(500);

// ---------- `changes` por tipo ----------

export const cadastralChangesSchema = z
  .object({
    fields: z
      .array(
        z
          .object({
            field: z.string().trim().min(1).max(60),
            from: z.string().trim().max(500).nullable(),
            to: z.string().trim().max(500),
          })
          .strict(),
      )
      .min(1, 'List at least one changed field.')
      .max(50),
  })
  .strict();

export const itemInclusionChangesSchema = z
  .object({ coveredItemId: z.uuid(), coverages: proposalCoverageInputListSchema })
  .strict();

export const itemExclusionChangesSchema = z.object({ policyItemId: z.uuid() }).strict();

export const coverageChangeChangesSchema = z
  .object({
    policyItemId: z.uuid(),
    upsert: z.array(proposalCoverageInputSchema).max(100).default([]),
    remove: z.array(z.uuid()).max(100).default([]),
  })
  .strict()
  .refine((value) => value.upsert.length + value.remove.length > 0, {
    message: 'Provide at least one coverage to add, change or remove.',
  })
  .refine(
    (value) => new Set(value.upsert.map((item) => item.coverageId)).size === value.upsert.length,
    { message: 'The same coverage was provided more than once.' },
  )
  .refine((value) => !value.upsert.some((item) => value.remove.includes(item.coverageId)), {
    message: 'A coverage cannot be changed and removed at the same time.',
  });

export const premiumAdjustmentChangesSchema = z.object({}).strict();

/** Schema de `changes` de cada tipo (o serviço usa para validar um `PATCH`). */
export const ENDORSEMENT_CHANGES_SCHEMAS = {
  CADASTRAL: cadastralChangesSchema,
  ITEM_INCLUSION: itemInclusionChangesSchema,
  ITEM_EXCLUSION: itemExclusionChangesSchema,
  COVERAGE_CHANGE: coverageChangeChangesSchema,
  PREMIUM_ADJUSTMENT: premiumAdjustmentChangesSchema,
} as const;

export type CadastralChanges = z.infer<typeof cadastralChangesSchema>;
export type ItemInclusionChanges = z.infer<typeof itemInclusionChangesSchema>;
export type ItemExclusionChanges = z.infer<typeof itemExclusionChangesSchema>;
export type CoverageChangeChanges = z.infer<typeof coverageChangeChangesSchema>;
export type PremiumAdjustmentChanges = z.infer<typeof premiumAdjustmentChangesSchema>;

export type EndorsementChanges =
  | { type: 'CADASTRAL'; changes: CadastralChanges }
  | { type: 'ITEM_INCLUSION'; changes: ItemInclusionChanges }
  | { type: 'ITEM_EXCLUSION'; changes: ItemExclusionChanges }
  | { type: 'COVERAGE_CHANGE'; changes: CoverageChangeChanges }
  | { type: 'PREMIUM_ADJUSTMENT'; changes: PremiumAdjustmentChanges };

// ---------- Entradas ----------

/** Campos comuns da criação e da edição. */
const baseFields = {
  description: z.string().trim().min(3).max(5000),
  effectiveDate: dateOnlySchema,
  /** Prêmio líquido com sinal: > 0 cobrança adicional, < 0 restituição, 0 sem efeito financeiro. */
  premiumDelta: signedMoneyStringSchema,
  /** Só quando `premiumDelta > 0` (1 a 12). */
  installmentsCount: installmentsCountSchema.nullable().optional(),
  /** Só quando `premiumDelta > 0`. */
  firstDueDate: dateOnlySchema.nullable().optional(),
};

const createVariant = <T extends EndorsementType, S extends z.ZodType>(type: T, changes: S) =>
  z.object({ policyId: z.uuid(), type: z.literal(type), ...baseFields, changes }).strict();

/** Criação: `changes` validado conforme o `type` (PRD, seção 8.9). */
export const endorsementCreateBodySchema = z.discriminatedUnion('type', [
  createVariant('CADASTRAL', cadastralChangesSchema),
  createVariant('ITEM_INCLUSION', itemInclusionChangesSchema),
  createVariant('ITEM_EXCLUSION', itemExclusionChangesSchema),
  createVariant('COVERAGE_CHANGE', coverageChangeChangesSchema),
  createVariant('PREMIUM_ADJUSTMENT', premiumAdjustmentChangesSchema),
]);
export type EndorsementCreateBody = z.infer<typeof endorsementCreateBodySchema>;

/**
 * Edição (só em `DRAFT`). Apólice e tipo não mudam; `changes`, quando enviado, é validado pelo
 * serviço com o schema do tipo do endosso.
 */
export const endorsementUpdateBodySchema = z
  .object({
    description: baseFields.description.optional(),
    effectiveDate: baseFields.effectiveDate.optional(),
    premiumDelta: baseFields.premiumDelta.optional(),
    installmentsCount: baseFields.installmentsCount,
    firstDueDate: baseFields.firstDueDate,
    changes: z.record(z.string(), z.unknown()).optional(),
  })
  .strict()
  .refine((body) => Object.values(body).some((value) => value !== undefined), {
    message: 'Provide at least one field to change.',
  });
export type EndorsementUpdateBody = z.infer<typeof endorsementUpdateBodySchema>;

export const endorsementStatusBodySchema = z.discriminatedUnion('status', [
  z.object({ status: z.literal('REQUESTED') }).strict(),
  z.object({ status: z.literal('REJECTED'), reason: reasonSchema }).strict(),
  z.object({ status: z.literal('CANCELLED'), reason: reasonSchema }).strict(),
]);
export type EndorsementStatusBody = z.infer<typeof endorsementStatusBodySchema>;

export const endorsementIssueBodySchema = z
  .object({
    insurerEndorsementNumber: z.string().trim().min(1, 'Provide the endorsement number.').max(40),
    issueDate: dateOnlySchema,
  })
  .strict();
export type EndorsementIssueBody = z.infer<typeof endorsementIssueBodySchema>;

// ---------- Listagem ----------

export const endorsementsFilterSchema = z.object({
  policyId: z.uuid().optional(),
  status: endorsementStatusSchema.optional(),
  type: endorsementTypeSchema.optional(),
  effectiveDateFrom: dateOnlySchema.optional(),
  effectiveDateTo: dateOnlySchema.optional(),
});
export type EndorsementsFilter = z.infer<typeof endorsementsFilterSchema>;

// ---------- Respostas ----------

export const endorsementResponseSchema = z.object({
  id: z.uuid(),
  policy: z.object({
    id: z.uuid(),
    policyNumber: z.string(),
    status: policyStatusSchema,
    client: z.object({ id: z.uuid(), name: z.string() }),
  }),
  /** Sequência interna por apólice (1, 2, 3...). */
  number: z.number().int(),
  insurerEndorsementNumber: z.string().nullable(),
  type: endorsementTypeSchema,
  status: endorsementStatusSchema,
  description: z.string(),
  effectiveDate: z.iso.date(),
  requestedAt: z.iso.datetime().nullable(),
  issueDate: z.iso.date().nullable(),
  premiumDelta: z.string(),
  iofDelta: z.string(),
  totalDelta: z.string(),
  installmentsCount: z.number().int().nullable(),
  firstDueDate: z.iso.date().nullable(),
  /** Instruções do tipo, como foram gravadas (PRD, seção 8.9). */
  changes: z.record(z.string(), z.unknown()),
  rejectionReason: z.string().nullable(),
  cancellationReason: z.string().nullable(),
  createdById: z.string().nullable(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type EndorsementResponse = z.infer<typeof endorsementResponseSchema>;
