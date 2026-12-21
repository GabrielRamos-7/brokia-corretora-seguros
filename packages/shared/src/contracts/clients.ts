// Contratos do módulo clients (PRD, seções 8.3 e 9.4).
import { z } from 'zod';
import {
  addressFields,
  hasSomeField,
  normalizeDocument,
  optionalDateOnlySchema,
  optionalEmailSchema,
  optionalNotesSchema,
  optionalPhoneSchema,
  optionalText,
  personTypeSchema,
  recordStatusSchema,
} from './common.js';

const clientNameSchema = z.string().trim().min(2).max(150);

/** Campos editáveis de um cliente (comuns a criação e edição). */
const clientProfileFields = {
  tradeName: optionalText(150), // só pessoa jurídica
  email: optionalEmailSchema,
  phone: optionalPhoneSchema,
  mobile: optionalPhoneSchema,
  birthDate: optionalDateOnlySchema, // só pessoa física
  occupation: optionalText(100),
  stateRegistration: optionalText(30), // só pessoa jurídica
  ...addressFields,
  producerId: z.uuid().nullable().optional(),
  notes: optionalNotesSchema,
};

/**
 * Criação: `document` é CPF para pessoa física e CNPJ (numérico ou alfanumérico) para jurídica,
 * gravado sem máscara. Campos do outro tipo são aceitos e gravados como `null` (D-101).
 */
export const clientCreateBodySchema = z
  .object({
    type: personTypeSchema,
    name: clientNameSchema,
    document: z.string().trim().min(1, 'Informe o CPF ou CNPJ.'),
    ...clientProfileFields,
  })
  .strict()
  .transform((body, ctx) => {
    const document = normalizeDocument(body.type, body.document);
    if (!document) {
      ctx.addIssue({
        code: 'custom',
        path: ['document'],
        message: body.type === 'INDIVIDUAL' ? 'CPF inválido.' : 'CNPJ inválido.',
      });
      return z.NEVER;
    }
    return { ...body, document };
  });
export type ClientCreateBody = z.infer<typeof clientCreateBodySchema>;
export type ClientCreateInput = z.input<typeof clientCreateBodySchema>;

/** Edição: `type` e `document` não mudam (o schema estrito recusa com 400). */
export const clientUpdateBodySchema = z
  .object({
    name: clientNameSchema.optional(),
    ...clientProfileFields,
    status: recordStatusSchema.optional(),
  })
  .strict()
  .refine(hasSomeField, { message: 'Informe ao menos um campo para alterar.' });
export type ClientUpdateBody = z.infer<typeof clientUpdateBodySchema>;

export const CLIENT_SORT_FIELDS = ['createdAt', 'name'] as const;

export const clientsFilterSchema = z.object({
  q: z.string().trim().min(1).max(100).optional(),
  type: personTypeSchema.optional(),
  status: recordStatusSchema.optional(),
  producerId: z.uuid().optional(),
});
export type ClientsFilter = z.infer<typeof clientsFilterSchema>;

const partnerRefSchema = z.object({ id: z.uuid(), name: z.string() });

export const clientListItemSchema = z.object({
  id: z.uuid(),
  type: personTypeSchema,
  name: z.string(),
  tradeName: z.string().nullable(),
  document: z.string(),
  email: z.string().nullable(),
  phone: z.string().nullable(),
  mobile: z.string().nullable(),
  city: z.string().nullable(),
  state: z.string().nullable(),
  status: recordStatusSchema,
  producer: partnerRefSchema.nullable(),
  createdAt: z.iso.datetime(),
});
export type ClientListItem = z.infer<typeof clientListItemSchema>;

/** Resumo de IA do registro (gerado na Sprint 19; `null` enquanto não existir). */
export const aiSummaryResponseSchema = z.object({
  status: z.enum(['PENDING', 'PROCESSING', 'COMPLETED', 'FAILED']),
  content: z.string().nullable(),
  error: z.string().nullable(),
  requestedAt: z.iso.datetime().nullable(),
  generatedAt: z.iso.datetime().nullable(),
});
export type AiSummaryResponse = z.infer<typeof aiSummaryResponseSchema>;

export const clientResponseSchema = clientListItemSchema.extend({
  birthDate: z.iso.date().nullable(),
  occupation: z.string().nullable(),
  stateRegistration: z.string().nullable(),
  zipCode: z.string().nullable(),
  street: z.string().nullable(),
  number: z.string().nullable(),
  complement: z.string().nullable(),
  district: z.string().nullable(),
  notes: z.string().nullable(),
  /** Agente do produtor responsável (se houver). */
  agent: partnerRefSchema.nullable(),
  counts: z.object({
    coveredItems: z.number().int(),
    proposals: z.number().int(),
    policies: z.number().int(),
    claims: z.number().int(),
    deals: z.number().int(),
    attachments: z.number().int(),
  }),
  aiSummary: aiSummaryResponseSchema.nullable(),
  updatedAt: z.iso.datetime(),
});
export type ClientResponse = z.infer<typeof clientResponseSchema>;
