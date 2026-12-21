// Contratos do módulo covered-items (PRD, seções 8.6 e 9.7). Os `details` de cada tipo estão em
// `covered-item-details.ts`.
import { z } from 'zod';
import { coveredItemTypeSchema, parseCoveredItemDetails } from '../covered-item-details.js';
import { recordStatusSchema } from './common.js';

const descriptionSchema = z.string().trim().min(2).max(200);

/** Criação: `details` validado (e normalizado) pelo schema do `type`. */
export const coveredItemCreateBodySchema = z
  .object({
    clientId: z.uuid(),
    type: coveredItemTypeSchema,
    description: descriptionSchema,
    details: z.record(z.string(), z.unknown()),
  })
  .strict()
  .transform((body, ctx) => {
    const parsed = parseCoveredItemDetails(body.type, body.details);
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        ctx.addIssue({ code: 'custom', message: issue.message, path: ['details', ...issue.path] });
      }
      return z.NEVER;
    }
    return { ...body, details: parsed.data as Record<string, unknown> };
  });
export type CoveredItemCreateBody = z.infer<typeof coveredItemCreateBodySchema>;

/**
 * Edição: `clientId` e `type` não mudam. `details` substitui os detalhes inteiros e é validado
 * pelo serviço com o schema do tipo do item.
 */
export const coveredItemUpdateBodySchema = z
  .object({
    description: descriptionSchema.optional(),
    details: z.record(z.string(), z.unknown()).optional(),
    status: recordStatusSchema.optional(),
  })
  .strict()
  .refine((body) => Object.values(body).some((value) => value !== undefined), {
    message: 'Informe ao menos um campo para alterar.',
  });
export type CoveredItemUpdateBody = z.infer<typeof coveredItemUpdateBodySchema>;

export const COVERED_ITEM_SORT_FIELDS = ['createdAt', 'description'] as const;

export const coveredItemsFilterSchema = z.object({
  clientId: z.uuid().optional(),
  type: coveredItemTypeSchema.optional(),
  q: z.string().trim().min(1).max(100).optional(),
  status: recordStatusSchema.optional(),
});
export type CoveredItemsFilter = z.infer<typeof coveredItemsFilterSchema>;

export const coveredItemResponseSchema = z.object({
  id: z.uuid(),
  client: z.object({ id: z.uuid(), name: z.string(), document: z.string() }),
  type: coveredItemTypeSchema,
  description: z.string(),
  identifier: z.string().nullable(),
  details: z.record(z.string(), z.unknown()),
  status: recordStatusSchema,
  /** Só no detalhe: propostas e apólices em que o item aparece. */
  proposals: z.array(z.object({ id: z.uuid(), number: z.string(), status: z.string() })).optional(),
  policies: z
    .array(z.object({ id: z.uuid(), policyNumber: z.string(), status: z.string() }))
    .optional(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type CoveredItemResponse = z.infer<typeof coveredItemResponseSchema>;
