// Coberturas contratadas de um item de proposta ou apólice (PRD, decisão D-87). Ficam em JSON
// (ProposalItem.coverages, PolicyItem.coverages) como snapshot do catálogo. Valores em dinheiro
// são strings decimais ("1234.56"), nunca number: o serviço calcula com decimal.js.
import { z } from 'zod';

/** Valor monetário em string decimal: até 12 dígitos inteiros e 2 casas (cabe em Decimal(14,2)). */
export const moneyStringSchema = z
  .string()
  .trim()
  .regex(/^\d{1,12}(\.\d{1,2})?$/, 'Provide a valid amount with up to 2 decimal places.');

export const coverageSelectionSchema = z
  .object({
    coverageId: z.uuid(),
    code: z.string().trim().min(1).max(40),
    name: z.string().trim().min(1).max(120),
    isBasic: z.boolean(),
    insuredAmount: moneyStringSchema,
    deductibleAmount: moneyStringSchema.nullable().optional(),
    premiumAmount: moneyStringSchema.nullable().optional(),
  })
  .strict();
export type CoverageSelection = z.infer<typeof coverageSelectionSchema>;

/** Lista de coberturas de um item: ao menos uma, sem repetir a mesma cobertura do catálogo. */
export const coverageSelectionListSchema = z
  .array(coverageSelectionSchema)
  .min(1, 'Select at least one coverage.')
  .max(100)
  .refine((items) => new Set(items.map((item) => item.coverageId)).size === items.length, {
    message: 'The same coverage was provided more than once.',
  });
export type CoverageSelectionList = z.infer<typeof coverageSelectionListSchema>;
