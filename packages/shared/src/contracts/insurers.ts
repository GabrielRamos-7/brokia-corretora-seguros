// Contratos do módulo insurers (PRD, seções 8.4 e 9.5).
import { z } from 'zod';
import {
  cnpjSchema,
  hasSomeField,
  optionalEmailSchema,
  optionalNotesSchema,
  optionalPhoneSchema,
  optionalText,
  percentSchema,
  recordStatusSchema,
} from './common.js';

const insurerNameSchema = z.string().trim().min(2).max(120);

/** Comissão padrão da seguradora: de 0,01 a 100. */
export const commissionRatePercentSchema = percentSchema(
  0.01,
  'The default commission must be between 0.01% and 100%.',
);

const optionalWebsite = z
  .string()
  .trim()
  .max(200)
  .nullable()
  .optional()
  .transform((value) => (value === '' ? null : value))
  .refine((value) => value == null || /^https?:\/\/\S+\.\S+$/i.test(value), {
    message: 'Provide the website with http:// or https://.',
  });

const insurerFields = {
  legalName: optionalText(150),
  cnpj: cnpjSchema.nullable().optional(),
  susepCode: optionalText(30),
  email: optionalEmailSchema,
  phone: optionalPhoneSchema,
  website: optionalWebsite,
  defaultCommissionRatePercent: commissionRatePercentSchema.nullable().optional(),
  notes: optionalNotesSchema,
};

export const insurerCreateBodySchema = z
  .object({ name: insurerNameSchema, ...insurerFields })
  .strict();
export type InsurerCreateBody = z.infer<typeof insurerCreateBodySchema>;

export const insurerUpdateBodySchema = z
  .object({
    name: insurerNameSchema.optional(),
    ...insurerFields,
    status: recordStatusSchema.optional(),
  })
  .strict()
  .refine(hasSomeField, { message: 'Provide at least one field to change.' });
export type InsurerUpdateBody = z.infer<typeof insurerUpdateBodySchema>;

export const INSURER_SORT_FIELDS = ['createdAt', 'name'] as const;

export const insurersFilterSchema = z.object({
  q: z.string().trim().min(1).max(100).optional(),
  status: recordStatusSchema.optional(),
});
export type InsurersFilter = z.infer<typeof insurersFilterSchema>;

export const insurerResponseSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  legalName: z.string().nullable(),
  cnpj: z.string().nullable(),
  susepCode: z.string().nullable(),
  email: z.string().nullable(),
  phone: z.string().nullable(),
  website: z.string().nullable(),
  defaultCommissionRatePercent: z.string().nullable(),
  status: recordStatusSchema,
  notes: z.string().nullable(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type InsurerResponse = z.infer<typeof insurerResponseSchema>;
