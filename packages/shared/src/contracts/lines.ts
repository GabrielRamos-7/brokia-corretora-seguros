// Contratos dos módulos lines e coverages (PRD, seções 8.4 e 9.5): ramos e o catálogo de
// coberturas de cada ramo. As coberturas CONTRATADAS de um item ficam em `coverages.ts`.
import { z } from 'zod';
import { hasSomeField, optionalText, percentSchema, recordStatusSchema } from './common.js';

/** Código do ramo: 2 a 10 caracteres `[A-Z0-9_]` (aceita minúsculas e converte). */
export const lineCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9_]{2,10}$/, 'Use de 2 a 10 caracteres entre A-Z, 0-9 e _.');

/** Código da cobertura: 2 a 40 caracteres `[A-Z0-9_]`, único dentro do ramo. */
export const coverageCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9_]{2,40}$/, 'Use de 2 a 40 caracteres entre A-Z, 0-9 e _.');

const lineNameSchema = z.string().trim().min(2).max(100);
const coverageNameSchema = z.string().trim().min(2).max(120);

/** Alíquota de IOF do ramo: de 0 a 100. */
export const iofRatePercentSchema = percentSchema(0, 'O IOF deve estar entre 0% e 100%.');

// ---------- Ramos ----------

export const lineCreateBodySchema = z
  .object({
    code: lineCodeSchema,
    name: lineNameSchema,
    description: optionalText(500),
    iofRatePercent: iofRatePercentSchema,
  })
  .strict();
export type LineCreateBody = z.infer<typeof lineCreateBodySchema>;

export const lineUpdateBodySchema = z
  .object({
    code: lineCodeSchema.optional(),
    name: lineNameSchema.optional(),
    description: optionalText(500),
    iofRatePercent: iofRatePercentSchema.optional(),
    status: recordStatusSchema.optional(),
  })
  .strict()
  .refine(hasSomeField, { message: 'Informe ao menos um campo para alterar.' });
export type LineUpdateBody = z.infer<typeof lineUpdateBodySchema>;

export const LINE_SORT_FIELDS = ['name', 'code', 'createdAt'] as const;

export const linesFilterSchema = z.object({
  q: z.string().trim().min(1).max(100).optional(),
  status: recordStatusSchema.optional(),
});
export type LinesFilter = z.infer<typeof linesFilterSchema>;

const lineRefSchema = z.object({ id: z.uuid(), code: z.string(), name: z.string() });

export const lineResponseSchema = z.object({
  id: z.uuid(),
  code: z.string(),
  name: z.string(),
  description: z.string().nullable(),
  iofRatePercent: z.string(),
  status: recordStatusSchema,
  coveragesCount: z.number().int(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type LineResponse = z.infer<typeof lineResponseSchema>;

// ---------- Coberturas do catálogo ----------

export const coverageCreateBodySchema = z
  .object({
    lineId: z.uuid(),
    code: coverageCodeSchema,
    name: coverageNameSchema,
    description: optionalText(500),
    isBasic: z.boolean().optional(),
  })
  .strict();
export type CoverageCreateBody = z.infer<typeof coverageCreateBodySchema>;

/** O ramo da cobertura não muda. */
export const coverageUpdateBodySchema = z
  .object({
    code: coverageCodeSchema.optional(),
    name: coverageNameSchema.optional(),
    description: optionalText(500),
    isBasic: z.boolean().optional(),
    status: recordStatusSchema.optional(),
  })
  .strict()
  .refine(hasSomeField, { message: 'Informe ao menos um campo para alterar.' });
export type CoverageUpdateBody = z.infer<typeof coverageUpdateBodySchema>;

export const COVERAGE_SORT_FIELDS = ['name', 'code', 'createdAt'] as const;

export const coveragesFilterSchema = z.object({
  lineId: z.uuid().optional(),
  q: z.string().trim().min(1).max(100).optional(),
  status: recordStatusSchema.optional(),
});
export type CoveragesFilter = z.infer<typeof coveragesFilterSchema>;

export const coverageResponseSchema = z.object({
  id: z.uuid(),
  line: lineRefSchema,
  code: z.string(),
  name: z.string(),
  description: z.string().nullable(),
  isBasic: z.boolean(),
  status: recordStatusSchema,
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type CoverageResponse = z.infer<typeof coverageResponseSchema>;

/** Detalhe do ramo: traz as coberturas do catálogo (básica primeiro). */
export const lineDetailResponseSchema = lineResponseSchema.extend({
  coverages: z.array(coverageResponseSchema.omit({ line: true })),
});
export type LineDetailResponse = z.infer<typeof lineDetailResponseSchema>;
