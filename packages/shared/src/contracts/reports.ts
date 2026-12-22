// Contratos de relatórios e exportações (PRD, seções 8.12.4, 8.16 e 9.16). A prévia é síncrona e
// paginada; a exportação (PDF ou CSV) é sempre gerada em segundo plano pelo worker.
import { z } from 'zod';
import { claimStatusSchema } from './claims.js';
import { commissionKindSchema, commissionStatusSchema, splitStatusSchema } from './commissions.js';
import { dateOnlySchema } from './common.js';
import { partnerKindSchema } from './partners.js';
import { renewalStatusSchema } from './renewals.js';

// ---------- Tipos e formatos ----------

export const REPORT_TYPES = [
  'PORTFOLIO',
  'PRODUCTION',
  'RENEWALS',
  'CLAIMS',
  'COMMISSIONS',
  'SPLITS',
] as const;
export const reportTypeSchema = z.enum(REPORT_TYPES);
export type ReportType = z.infer<typeof reportTypeSchema>;

export const REPORT_TYPE_LABELS: Record<ReportType, string> = {
  PORTFOLIO: 'Carteira',
  PRODUCTION: 'Produção',
  RENEWALS: 'Renovações',
  CLAIMS: 'Sinistros',
  COMMISSIONS: 'Comissões',
  SPLITS: 'Repasses',
};

export const REPORT_FORMATS = ['PDF', 'CSV'] as const;
export const reportFormatSchema = z.enum(REPORT_FORMATS);
export type ReportFormat = z.infer<typeof reportFormatSchema>;

export const EXPORT_STATUSES = ['PENDING', 'PROCESSING', 'COMPLETED', 'FAILED', 'EXPIRED'] as const;
export const exportStatusSchema = z.enum(EXPORT_STATUSES);
export type ExportStatus = z.infer<typeof exportStatusSchema>;

export const EXPORT_STATUS_LABELS: Record<ExportStatus, string> = {
  PENDING: 'Na fila',
  PROCESSING: 'Gerando',
  COMPLETED: 'Pronto',
  FAILED: 'Falhou',
  EXPIRED: 'Expirado',
};

/** Limites de linhas por formato (seção 8.16). */
export const REPORT_MAX_ROWS: Record<ReportFormat, number> = { CSV: 100_000, PDF: 5_000 };

// ---------- Filtros por tipo ----------

/** `from` ≤ `to` quando os dois vierem. */
function orderedRange<T extends Record<string, unknown>>(
  schema: z.ZodType<T>,
  fromKey: keyof T & string,
  toKey: keyof T & string,
) {
  return schema.refine(
    (value) => !value[fromKey] || !value[toKey] || String(value[fromKey]) <= String(value[toKey]),
    { message: 'The start date must be on or before the end date.', path: [toKey] },
  );
}

export const portfolioReportFiltersSchema = z
  .object({
    insurerId: z.uuid().optional(),
    lineId: z.uuid().optional(),
    producerId: z.uuid().optional(),
    agentId: z.uuid().optional(),
    /** Data de referência da vigência (padrão: hoje). */
    referenceDate: dateOnlySchema.optional(),
  })
  .strict();

export const productionReportFiltersSchema = orderedRange(
  z
    .object({
      /** Padrão: primeiro dia do mês atual. */
      from: dateOnlySchema.optional(),
      /** Padrão: hoje. */
      to: dateOnlySchema.optional(),
      insurerId: z.uuid().optional(),
      lineId: z.uuid().optional(),
      producerId: z.uuid().optional(),
    })
    .strict(),
  'from',
  'to',
);

export const renewalsReportFiltersSchema = orderedRange(
  z
    .object({
      dueFrom: dateOnlySchema.optional(),
      dueTo: dateOnlySchema.optional(),
      status: renewalStatusSchema.optional(),
    })
    .strict(),
  'dueFrom',
  'dueTo',
);

export const claimsReportFiltersSchema = orderedRange(
  z
    .object({
      occurrenceFrom: dateOnlySchema.optional(),
      occurrenceTo: dateOnlySchema.optional(),
      status: claimStatusSchema.optional(),
      insurerId: z.uuid().optional(),
    })
    .strict(),
  'occurrenceFrom',
  'occurrenceTo',
);

export const commissionsReportFiltersSchema = orderedRange(
  z
    .object({
      competenceFrom: dateOnlySchema.optional(),
      competenceTo: dateOnlySchema.optional(),
      insurerId: z.uuid().optional(),
      lineId: z.uuid().optional(),
      status: commissionStatusSchema.optional(),
      kind: commissionKindSchema.optional(),
      producerId: z.uuid().optional(),
      agentId: z.uuid().optional(),
    })
    .strict(),
  'competenceFrom',
  'competenceTo',
);

export const splitsReportFiltersSchema = orderedRange(
  z
    .object({
      /** Competência da comissão de origem. */
      from: dateOnlySchema.optional(),
      to: dateOnlySchema.optional(),
      /** Ignorado para agent/producer: sempre o próprio parceiro. */
      partnerId: z.uuid().optional(),
      partnerKind: partnerKindSchema.optional(),
      status: splitStatusSchema.optional(),
    })
    .strict(),
  'from',
  'to',
);

export const REPORT_FILTER_SCHEMAS = {
  PORTFOLIO: portfolioReportFiltersSchema,
  PRODUCTION: productionReportFiltersSchema,
  RENEWALS: renewalsReportFiltersSchema,
  CLAIMS: claimsReportFiltersSchema,
  COMMISSIONS: commissionsReportFiltersSchema,
  SPLITS: splitsReportFiltersSchema,
} as const satisfies Record<ReportType, z.ZodType>;

export interface ReportFiltersByType {
  PORTFOLIO: z.infer<typeof portfolioReportFiltersSchema>;
  PRODUCTION: z.infer<typeof productionReportFiltersSchema>;
  RENEWALS: z.infer<typeof renewalsReportFiltersSchema>;
  CLAIMS: z.infer<typeof claimsReportFiltersSchema>;
  COMMISSIONS: z.infer<typeof commissionsReportFiltersSchema>;
  SPLITS: z.infer<typeof splitsReportFiltersSchema>;
}

// ---------- Catálogo ----------

export const REPORT_FILTER_KINDS = [
  'date',
  'insurer',
  'line',
  'producer',
  'agent',
  'partner',
  'enum',
] as const;
export const reportFilterKindSchema = z.enum(REPORT_FILTER_KINDS);

export const reportFilterDescriptorSchema = z.object({
  key: z.string(),
  label: z.string(),
  kind: reportFilterKindSchema,
  /** Opções de `enum`. */
  options: z.array(z.object({ value: z.string(), label: z.string() })).optional(),
});
export type ReportFilterDescriptor = z.infer<typeof reportFilterDescriptorSchema>;

export const REPORT_COLUMN_KINDS = ['text', 'date', 'money', 'percent', 'int', 'enum'] as const;
export const reportColumnKindSchema = z.enum(REPORT_COLUMN_KINDS);
export type ReportColumnKind = z.infer<typeof reportColumnKindSchema>;

export const reportColumnSchema = z.object({
  key: z.string(),
  label: z.string(),
  kind: reportColumnKindSchema,
  /** Rótulos pt-BR dos códigos (só colunas `enum`). */
  labels: z.record(z.string(), z.string()).optional(),
});
export type ReportColumn = z.infer<typeof reportColumnSchema>;

export const reportCatalogItemSchema = z.object({
  type: reportTypeSchema,
  label: z.string(),
  description: z.string(),
  formats: z.array(reportFormatSchema),
  filters: z.array(reportFilterDescriptorSchema),
  columns: z.array(reportColumnSchema),
});
export type ReportCatalogItem = z.infer<typeof reportCatalogItemSchema>;

export const reportCatalogResponseSchema = z.array(reportCatalogItemSchema);

// ---------- Prévia ----------

/** Valor de célula: dinheiro e percentual em string ("1234.56"), datas AAAA-MM-DD, enum pelo código. */
export const reportCellSchema = z.union([z.string(), z.number(), z.null()]);
export type ReportCell = z.infer<typeof reportCellSchema>;
export type ReportRow = Record<string, ReportCell>;

export const reportSummaryItemSchema = z.object({
  key: z.string(),
  label: z.string(),
  kind: reportColumnKindSchema,
  value: reportCellSchema,
});
export type ReportSummaryItem = z.infer<typeof reportSummaryItemSchema>;

export const reportBreakdownSchema = z.object({
  key: z.string(),
  label: z.string(),
  columns: z.array(reportColumnSchema),
  rows: z.array(z.record(z.string(), reportCellSchema)),
});
export type ReportBreakdown = z.infer<typeof reportBreakdownSchema>;

/** Totais do filtro inteiro (não só da página). */
export const reportTotalsSchema = z.object({
  summary: z.array(reportSummaryItemSchema),
  breakdowns: z.array(reportBreakdownSchema),
});
export type ReportTotals = z.infer<typeof reportTotalsSchema>;

export const reportPreviewResponseSchema = z.object({
  type: reportTypeSchema,
  /** Filtros efetivos (com os padrões aplicados pelo servidor). */
  filters: z.record(z.string(), z.unknown()),
  columns: z.array(reportColumnSchema),
  data: z.array(z.record(z.string(), reportCellSchema)),
  meta: z.object({
    page: z.number().int(),
    pageSize: z.number().int(),
    total: z.number().int(),
    totalPages: z.number().int(),
  }),
  totals: reportTotalsSchema,
});
export type ReportPreviewResponse = z.infer<typeof reportPreviewResponseSchema>;

// ---------- Exportações ----------

export const reportExportCreateBodySchema = z
  .object({
    type: reportTypeSchema,
    format: reportFormatSchema,
    /** Validado pelo schema do tipo (REPORT_FILTER_SCHEMAS). */
    filters: z.record(z.string(), z.unknown()).default({}),
  })
  .strict();
export type ReportExportCreateBody = z.infer<typeof reportExportCreateBodySchema>;

export const reportExportCreatedSchema = z.object({
  exportId: z.uuid(),
  jobId: z.string(),
  status: z.literal('PENDING'),
});
export type ReportExportCreated = z.infer<typeof reportExportCreatedSchema>;

export const reportExportsQuerySchema = z.object({
  status: exportStatusSchema.optional(),
});
export type ReportExportsQuery = z.infer<typeof reportExportsQuerySchema>;

export const reportExportResponseSchema = z.object({
  id: z.uuid(),
  type: reportTypeSchema,
  format: reportFormatSchema,
  status: exportStatusSchema,
  filters: z.record(z.string(), z.unknown()),
  fileName: z.string().nullable(),
  sizeBytes: z.number().int().nullable(),
  rowCount: z.number().int().nullable(),
  /** Motivo da falha (status FAILED). */
  error: z.string().nullable(),
  requestedBy: z.object({ id: z.string(), name: z.string() }).nullable(),
  createdAt: z.iso.datetime(),
  startedAt: z.iso.datetime().nullable(),
  completedAt: z.iso.datetime().nullable(),
  expiresAt: z.iso.datetime().nullable(),
});
export type ReportExportResponse = z.infer<typeof reportExportResponseSchema>;
