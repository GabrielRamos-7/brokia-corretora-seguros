// Contratos do módulo partners: agentes e produtores (PRD, seções 8.5 e 9.6; D-89).
import { z } from 'zod';
import {
  hasSomeField,
  optionalEmailSchema,
  optionalNotesSchema,
  optionalPhoneSchema,
  optionalText,
  percentSchema,
  personTypeSchema,
  recordStatusSchema,
} from './common.js';

export const PARTNER_KINDS = ['AGENT', 'PRODUCER'] as const;
export const partnerKindSchema = z.enum(PARTNER_KINDS);
export type PartnerKind = z.infer<typeof partnerKindSchema>;

export const PARTNER_KIND_LABELS: Record<PartnerKind, string> = {
  AGENT: 'Agente',
  PRODUCER: 'Produtor',
};

/** Percentual da comissão da corretora repassado ao parceiro: de 0 a 100. */
export const commissionSharePercentSchema = percentSchema(
  0,
  'The payout share must be between 0% and 100%.',
);

const partnerNameSchema = z.string().trim().min(2).max(150);

/** Documento opcional: CPF ou CNPJ conforme o tipo (validado pelo serviço, que conhece o tipo). */
const optionalDocument = z
  .string()
  .trim()
  .max(18)
  .nullable()
  .optional()
  .transform((value) => (value === '' ? null : value));

const partnerFields = {
  document: optionalDocument,
  email: optionalEmailSchema,
  phone: optionalPhoneSchema,
  susepCode: optionalText(30),
  commissionSharePercent: commissionSharePercentSchema.optional(),
  pixKey: optionalText(140),
  notes: optionalNotesSchema,
};

/**
 * Criação. `parentId` (agente) só vale para produtor; produtor é sempre pessoa física. Sem
 * `type`, produtor é pessoa física e agente também.
 */
export const partnerCreateBodySchema = z
  .object({
    kind: partnerKindSchema,
    type: personTypeSchema.optional(),
    name: partnerNameSchema,
    parentId: z.uuid().nullable().optional(),
    ...partnerFields,
  })
  .strict();
export type PartnerCreateBody = z.infer<typeof partnerCreateBodySchema>;

/**
 * Edição: `kind` não muda. `userId` vincula um membro da corretora com o papel correspondente
 * (`agent`/`producer`) e ainda sem vínculo; `null` desfaz o vínculo.
 */
export const partnerUpdateBodySchema = z
  .object({
    type: personTypeSchema.optional(),
    name: partnerNameSchema.optional(),
    parentId: z.uuid().nullable().optional(),
    ...partnerFields,
    userId: z.string().min(1).max(64).nullable().optional(),
    status: recordStatusSchema.optional(),
  })
  .strict()
  .refine(hasSomeField, { message: 'Provide at least one field to change.' });
export type PartnerUpdateBody = z.infer<typeof partnerUpdateBodySchema>;

export const PARTNER_SORT_FIELDS = ['name', 'createdAt'] as const;

export const partnersFilterSchema = z.object({
  kind: partnerKindSchema.optional(),
  q: z.string().trim().min(1).max(100).optional(),
  status: recordStatusSchema.optional(),
  type: personTypeSchema.optional(),
  parentId: z.uuid().optional(),
});
export type PartnersFilter = z.infer<typeof partnersFilterSchema>;

const partnerRefSchema = z.object({ id: z.uuid(), name: z.string() });

export const partnerProducerSummarySchema = z.object({
  id: z.uuid(),
  name: z.string(),
  commissionSharePercent: z.string(),
  status: recordStatusSchema,
});

export const partnerResponseSchema = z.object({
  id: z.uuid(),
  kind: partnerKindSchema,
  type: personTypeSchema,
  name: z.string(),
  document: z.string().nullable(),
  email: z.string().nullable(),
  phone: z.string().nullable(),
  susepCode: z.string().nullable(),
  commissionSharePercent: z.string(),
  pixKey: z.string().nullable(),
  status: recordStatusSchema,
  notes: z.string().nullable(),
  /** Agente do produtor (`null` = produtor direto da corretora; sempre `null` em agente). */
  parent: partnerRefSchema.nullable(),
  /** Usuário vinculado (login), se houver. */
  user: z.object({ id: z.string(), name: z.string(), email: z.string() }).nullable(),
  /** Só no detalhe de um agente: os produtores dele. */
  producers: z.array(partnerProducerSummarySchema).optional(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type PartnerResponse = z.infer<typeof partnerResponseSchema>;
