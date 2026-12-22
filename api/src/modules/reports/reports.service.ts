// Relatórios e exportações (PRD, seções 8.12.4, 8.16 e 9.16). Sem dependência do Fastify.
// - Prévia: síncrona, sempre paginada, com os totais do filtro inteiro.
// - Exportação: `createExport` grava o pedido (PENDING) e enfileira `reports.export`; o worker chama
//   `runExport`, que gera o arquivo num temporário, move para `STORAGE_DIR/reports/...`, marca
//   COMPLETED e notifica REPORT_READY na mesma transação; falha definitiva → `failExport`.
import type { ReadStream } from 'node:fs';
import {
  REPORT_FILTER_SCHEMAS,
  REPORT_MAX_ROWS,
  REPORT_TYPE_LABELS,
  REPORT_TYPES,
  type ExportStatus,
  type ReportCatalogItem,
  type ReportExportCreateBody,
  type ReportExportCreated,
  type ReportExportResponse,
  type ReportFiltersByType,
  type ReportFormat,
  type ReportPreviewResponse,
  type ReportRow,
  type ReportType,
} from '@brokia/shared';
import { env } from '../../core/config/env.js';
import { buildJobId } from '../../jobs/queues.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { audit } from '../../shared/audit/audit.service.js';
import { assertCan, can } from '../../shared/auth/assert-can.js';
import { buildPortfolioScope } from '../../shared/auth/portfolio-scope.js';
import type { RequestContext } from '../../shared/context/request-context.js';
import { formatDateBr, todayInSaoPaulo } from '../../shared/date/date.js';
import { basePrisma } from '../../shared/db/base-prisma.js';
import { getTenantPrisma, type TenantClient } from '../../shared/db/tenant-prisma.js';
import {
  AppError,
  ConflictError,
  ForbiddenError,
  GoneError,
  NotFoundError,
  RequestValidationError,
  ValidationError,
} from '../../shared/errors/domain-errors.js';
import {
  buildPage,
  toSkipTake,
  type Page,
  type PaginationQuery,
} from '../../shared/http/pagination.js';
import { publishNotifications } from '../../shared/notifications/notifications.publisher.js';
import { enqueue } from '../../shared/queues/queues.js';
import {
  commitReport,
  newReportTempPath,
  openReport,
} from '../../shared/storage/storage.service.js';
import { rm } from 'node:fs/promises';
import { insertNotifications } from '../notifications/notifications.service.js';
import {
  getDefinition,
  REPORT_DEFINITIONS,
  toCatalogItem,
  toColumn,
} from './report-definitions.js';
import * as repo from './reports.repository.js';
import { writeCsv } from './renderers/csv.js';
import { writePdf } from './renderers/pdf.js';
import { dateBr } from './renderers/format.js';

/** Linhas por consulta ao gerar o CSV (lotes em streaming). */
const EXPORT_BATCH_SIZE = 2_000;

const PDF_LIMIT_MESSAGE = 'Use the CSV format for reports with more than 5,000 rows.';
const CSV_LIMIT_MESSAGE = 'The report has more than 100,000 rows. Narrow the filters to export it.';

const MIME_TYPES: Record<ReportFormat, string> = {
  PDF: 'application/pdf',
  CSV: 'text/csv; charset=utf-8',
};

// ---------- Filtros ----------

function sqlContext(ctx: RequestContext): repo.ReportSqlContext {
  return { brokerageId: ctx.brokerageId, scope: buildPortfolioScope(ctx) };
}

function assertTypeAllowed(ctx: RequestContext, type: ReportType): void {
  assertCan(ctx, 'report', getDefinition(type).action);
}

/** Valida os filtros com o schema do tipo; erro → 400 com o caminho de cada campo. */
function parseFilters<T extends ReportType>(
  type: T,
  raw: unknown,
  path: string,
): ReportFiltersByType[T] {
  const result = REPORT_FILTER_SCHEMAS[type].safeParse(raw ?? {});
  if (!result.success) {
    throw new RequestValidationError(
      result.error.issues.map((issue) => ({
        path: [path, ...issue.path].join('.'),
        message: issue.message,
      })),
    );
  }
  return result.data as ReportFiltersByType[T];
}

/**
 * Filtros efetivos: padrões do servidor (datas relativas a hoje) e, para agent/producer nos
 * repasses, sem filtro de beneficiário (o escopo já restringe aos próprios).
 */
function effectiveFilters<T extends ReportType>(
  ctx: RequestContext,
  type: T,
  filters: ReportFiltersByType[T],
): ReportFiltersByType[T] {
  const result = getDefinition(type).withDefaults(filters, todayInSaoPaulo());
  if (type === 'SPLITS' && buildPortfolioScope(ctx).kind !== 'all') {
    const rest = { ...(result as ReportFiltersByType['SPLITS']) };
    delete rest.partnerId;
    delete rest.partnerKind;
    return rest as ReportFiltersByType[T];
  }
  return result;
}

function assertWithinLimit(format: ReportFormat, rows: number): void {
  if (rows > REPORT_MAX_ROWS[format]) {
    throw new ValidationError(format === 'PDF' ? PDF_LIMIT_MESSAGE : CSV_LIMIT_MESSAGE, {
      rows,
      limit: REPORT_MAX_ROWS[format],
    });
  }
}

// ---------- Catálogo e prévia ----------

export function catalog(ctx: RequestContext): ReportCatalogItem[] {
  const scope = buildPortfolioScope(ctx);
  return REPORT_TYPES.filter((type) => can(ctx, 'report', REPORT_DEFINITIONS[type].action)).map(
    (type) => toCatalogItem(REPORT_DEFINITIONS[type], scope),
  );
}

export async function preview(
  ctx: RequestContext,
  type: ReportType,
  query: PaginationQuery & Record<string, unknown>,
): Promise<ReportPreviewResponse> {
  assertTypeAllowed(ctx, type);
  const { page, pageSize, ...rawFilters } = query;
  const filters = effectiveFilters(ctx, type, parseFilters(type, rawFilters, 'querystring'));
  const c = sqlContext(ctx);
  const { skip, take } = toSkipTake({ page, pageSize });
  // Sequencial: cada consulta usa uma conexão; evita ocupar o pool com uma só requisição.
  const total = await repo.countRows(type, c, filters);
  const rows = await repo.findRows(type, c, filters, { offset: skip, limit: take });
  const totals = await repo.totals(type, c, filters);
  const def = getDefinition(type);
  return {
    type,
    filters,
    columns: def.columns.map(toColumn),
    ...buildPage(rows, total, { page, pageSize }),
    totals,
  };
}

// ---------- Exportações: pedido, listagem e download ----------

const exportSelect = {
  id: true,
  type: true,
  format: true,
  status: true,
  filters: true,
  fileName: true,
  sizeBytes: true,
  rowCount: true,
  error: true,
  requestedById: true,
  createdAt: true,
  startedAt: true,
  completedAt: true,
  expiresAt: true,
} as const satisfies Prisma.ReportExportSelect;

type ExportRow = Prisma.ReportExportGetPayload<{ select: typeof exportSelect }>;

/** Nomes de quem pediu (tabela global de usuários). */
async function requesterNames(ids: string[]): Promise<Map<string, string>> {
  if (ids.length === 0) return new Map();
  // PLATFORM-SCOPE: users é global (Better Auth); só id e nome de quem pediu exportações do tenant.
  const users = await basePrisma.user.findMany({
    where: { id: { in: [...new Set(ids)] } },
    select: { id: true, name: true },
  });
  return new Map(users.map((user) => [user.id, user.name]));
}

function toResponse(row: ExportRow, names: Map<string, string>): ReportExportResponse {
  return {
    id: row.id,
    type: row.type,
    format: row.format,
    status: row.status,
    filters: (row.filters ?? {}) as Record<string, unknown>,
    fileName: row.fileName,
    sizeBytes: row.sizeBytes,
    rowCount: row.rowCount,
    error: row.error,
    requestedBy: names.has(row.requestedById)
      ? { id: row.requestedById, name: names.get(row.requestedById)! }
      : null,
    createdAt: row.createdAt.toISOString(),
    startedAt: row.startedAt?.toISOString() ?? null,
    completedAt: row.completedAt?.toISOString() ?? null,
    expiresAt: row.expiresAt?.toISOString() ?? null,
  };
}

/** owner e admin veem todas as exportações da corretora; os demais só as próprias. */
function visibleWhere(ctx: RequestContext): Prisma.ReportExportWhereInput {
  if (ctx.role === 'owner' || ctx.role === 'admin' || ctx.role === 'system') return {};
  return { requestedById: ctx.userId ?? '' };
}

async function loadVisible(db: TenantClient, ctx: RequestContext, id: string): Promise<ExportRow> {
  const row = await db.reportExport.findFirst({
    where: { AND: [{ id }, visibleWhere(ctx)] },
    select: exportSelect,
  });
  if (!row) throw new NotFoundError('Export not found.');
  return row;
}

export async function createExport(
  ctx: RequestContext,
  body: ReportExportCreateBody,
): Promise<ReportExportCreated> {
  assertTypeAllowed(ctx, body.type);
  if (!ctx.userId) throw new ForbiddenError();
  const filters = effectiveFilters(
    ctx,
    body.type,
    parseFilters(body.type, body.filters, 'body.filters'),
  );
  assertWithinLimit(body.format, await repo.countRows(body.type, sqlContext(ctx), filters));

  const db = getTenantPrisma(ctx);
  const created = await db.$transaction(async (tx) => {
    const row = await tx.reportExport.create({
      data: {
        brokerageId: ctx.brokerageId,
        requestedById: ctx.userId!,
        type: body.type,
        format: body.format,
        filters: filters as Prisma.InputJsonValue,
      },
      select: { id: true },
    });
    await audit.record(tx, ctx, {
      action: 'report_export.create',
      entityType: 'report_export',
      entityId: row.id,
      after: { type: body.type, format: body.format, filters },
    });
    return row;
  });

  try {
    const jobId = await enqueue(
      'reports.export',
      { brokerageId: ctx.brokerageId, userId: ctx.userId, exportId: created.id },
      { jobId: buildJobId('report', created.id) },
    );
    return { exportId: created.id, jobId, status: 'PENDING' };
  } catch (error) {
    // Sem fila o pedido nunca seria processado: marca como falho para não ficar pendente.
    await db.reportExport.updateMany({
      where: { id: created.id, status: 'PENDING' },
      data: { status: 'FAILED', error: 'Não foi possível colocar a exportação na fila.' },
    });
    throw error;
  }
}

export async function listExports(
  ctx: RequestContext,
  query: PaginationQuery & { status?: ExportStatus },
): Promise<Page<ReportExportResponse>> {
  const db = getTenantPrisma(ctx);
  const where: Prisma.ReportExportWhereInput = {
    AND: [visibleWhere(ctx), query.status ? { status: query.status } : {}],
  };
  const { skip, take } = toSkipTake(query);
  const rows = await db.reportExport.findMany({
    where,
    select: exportSelect,
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    skip,
    take,
  });
  const total = await db.reportExport.count({ where });
  const names = await requesterNames(rows.map((row) => row.requestedById));
  return buildPage(
    rows.map((row) => toResponse(row, names)),
    total,
    query,
  );
}

export async function getExport(ctx: RequestContext, id: string): Promise<ReportExportResponse> {
  const row = await loadVisible(getTenantPrisma(ctx), ctx, id);
  return toResponse(row, await requesterNames([row.requestedById]));
}

export interface ExportDownload {
  stream: ReadStream;
  fileName: string;
  mimeType: string;
  sizeBytes: number | null;
}

export async function downloadExport(ctx: RequestContext, id: string): Promise<ExportDownload> {
  const db = getTenantPrisma(ctx);
  const row = await loadVisible(db, ctx, id);
  const expired =
    row.status === 'EXPIRED' ||
    (row.status === 'COMPLETED' && row.expiresAt !== null && row.expiresAt <= new Date());
  if (expired) throw new GoneError('The export has expired. Generate it again.');
  if (row.status === 'FAILED') throw new ConflictError('The export failed. Generate it again.');
  if (row.status !== 'COMPLETED') throw new ConflictError('The export is not ready yet.');

  const stored = await db.reportExport.findFirst({ where: { id }, select: { storageKey: true } });
  const stream = stored?.storageKey ? await openReport(stored.storageKey) : null;
  if (!stream) throw new GoneError('The export file is no longer available. Generate it again.');

  await audit.record(db, ctx, {
    action: 'report_export.download',
    entityType: 'report_export',
    entityId: id,
    after: { type: row.type, format: row.format, fileName: row.fileName },
  });
  return {
    stream,
    fileName: row.fileName ?? `relatorio.${row.format.toLowerCase()}`,
    mimeType: MIME_TYPES[row.format],
    sizeBytes: row.sizeBytes,
  };
}

// ---------- Geração (worker) ----------

/** Resumo legível dos filtros para o subtítulo do PDF: rótulos, datas pt-BR e nomes no lugar dos ids. */
async function describeFilters(
  db: TenantClient,
  type: ReportType,
  filters: Record<string, unknown>,
): Promise<string> {
  const defs = getDefinition(type).filters.filter((filter) => {
    const value = filters[filter.key];
    return value !== undefined && value !== null && value !== '';
  });
  const idsOf = (kinds: string[]) =>
    defs
      .filter((filter) => kinds.includes(filter.kind))
      .map((filter) => String(filters[filter.key]));
  const [insurers, lines, partners] = [
    await db.insurer.findMany({
      where: { id: { in: idsOf(['insurer']) } },
      select: { id: true, name: true },
    }),
    await db.insuranceLine.findMany({
      where: { id: { in: idsOf(['line']) } },
      select: { id: true, name: true },
    }),
    await db.partner.findMany({
      where: { id: { in: idsOf(['producer', 'agent', 'partner']) } },
      select: { id: true, name: true },
    }),
  ];
  const names = new Map([...insurers, ...lines, ...partners].map((row) => [row.id, row.name]));
  const parts = defs.map((filter) => {
    const value = String(filters[filter.key]);
    let text: string;
    if (filter.kind === 'date') text = dateBr(value);
    else if (filter.kind === 'enum') {
      text = filter.options?.find((option) => option.value === value)?.label ?? value;
    } else text = names.get(value) ?? 'não encontrado';
    return `${filter.label}: ${text}`;
  });
  return parts.length > 0 ? `Filtros — ${parts.join(' · ')}` : 'Sem filtros';
}

async function* rowBatches<T extends ReportType>(
  type: T,
  c: repo.ReportSqlContext,
  filters: ReportFiltersByType[T],
  limit: number,
): AsyncGenerator<ReportRow[]> {
  for (let offset = 0; offset < limit; offset += EXPORT_BATCH_SIZE) {
    const rows = await repo.findRows(type, c, filters, {
      offset,
      limit: Math.min(EXPORT_BATCH_SIZE, limit - offset),
    });
    if (rows.length > 0) yield rows;
    if (rows.length < EXPORT_BATCH_SIZE) return;
  }
}

function fileNameFor(type: ReportType, format: ReportFormat, today: string): string {
  return `${getDefinition(type).fileSlug}-${today}.${format.toLowerCase()}`;
}

export type RunExportResult =
  | { status: 'skipped'; reason: string }
  | { status: 'completed'; rowCount: number; sizeBytes: number };

/**
 * Gera o arquivo de uma exportação (job `reports.export`). Idempotente: sai sem fazer nada se o
 * pedido não existe ou não está PENDING/PROCESSING. Erros de regra (permissão perdida, limite de
 * linhas) são AppError: o processor os trata como falha definitiva.
 */
export async function runExport(ctx: RequestContext, exportId: string): Promise<RunExportResult> {
  const db = getTenantPrisma(ctx);
  const row = await db.reportExport.findFirst({
    where: { id: exportId },
    select: { ...exportSelect, requestedById: true },
  });
  if (!row) return { status: 'skipped', reason: 'not-found' };
  if (row.status !== 'PENDING' && row.status !== 'PROCESSING') {
    return { status: 'skipped', reason: `status-${row.status}` };
  }
  const claimed = await db.reportExport.updateMany({
    where: { id: exportId, status: { in: ['PENDING', 'PROCESSING'] } },
    data: { status: 'PROCESSING', startedAt: new Date(), error: null },
  });
  if (claimed.count === 0) return { status: 'skipped', reason: 'claimed' };

  const type = row.type;
  assertTypeAllowed(ctx, type);
  const filters = parseFilters(type, row.filters, 'filters');
  const c = sqlContext(ctx);
  const rowCount = await repo.countRows(type, c, filters);
  assertWithinLimit(row.format, rowCount);

  const today = todayInSaoPaulo();
  const tempPath = await newReportTempPath();
  let stored: { storageKey: string; sizeBytes: number };
  try {
    if (row.format === 'CSV') {
      await writeCsv(tempPath, getDefinition(type).columns, rowBatches(type, c, filters, rowCount));
    } else {
      // PLATFORM-SCOPE: nome da corretora do próprio contexto (brokerages não é modelo de tenant).
      const brokerage = await basePrisma.brokerage.findUnique({
        where: { id: ctx.brokerageId },
        select: { name: true },
      });
      await writePdf(tempPath, {
        title: `Relatório de ${REPORT_TYPE_LABELS[type].toLowerCase()}`,
        subtitle: await describeFilters(db, type, filters as Record<string, unknown>),
        brokerageName: brokerage?.name ?? '',
        generatedAt: new Date(),
        columns: getDefinition(type).columns,
        rows: await repo.findRows(type, c, filters, { offset: 0, limit: rowCount }),
        totals: await repo.totals(type, c, filters),
      });
    }
    stored = await commitReport(tempPath, ctx.brokerageId);
  } catch (error) {
    await rm(tempPath, { force: true });
    throw error;
  }

  const completedAt = new Date();
  const expiresAt = new Date(completedAt.getTime() + env.REPORT_EXPORT_TTL_DAYS * 86_400_000);
  const fileName = fileNameFor(type, row.format, today);
  const events = await db.$transaction(async (tx) => {
    await tx.reportExport.update({
      where: { id: exportId },
      data: {
        status: 'COMPLETED',
        storageKey: stored.storageKey,
        fileName,
        sizeBytes: stored.sizeBytes,
        rowCount,
        completedAt,
        expiresAt,
        error: null,
      },
    });
    return insertNotifications(tx, ctx.brokerageId, [
      {
        userId: row.requestedById,
        type: 'REPORT_READY',
        title: 'Relatório pronto',
        body: `O relatório de ${REPORT_TYPE_LABELS[type].toLowerCase()} (${row.format}) está pronto para download até ${formatDateBr(todayInSaoPaulo(expiresAt))}.`,
        link: `/reports?tab=exports&exportId=${exportId}`,
        dedupeKey: `report-ready:${exportId}`,
      },
    ]);
  });
  await publishNotifications(events);
  return { status: 'completed', rowCount, sizeBytes: stored.sizeBytes };
}

/** Motivo da falha mostrado ao usuário (pt-BR). */
export function exportFailureMessage(error: unknown): string {
  if (error instanceof AppError) {
    if (error.message === PDF_LIMIT_MESSAGE) {
      return 'O relatório passou de 5.000 linhas: use o formato CSV.';
    }
    if (error.message === CSV_LIMIT_MESSAGE) {
      return 'O relatório passou de 100.000 linhas: refine os filtros.';
    }
    if (error.statusCode === 403) return 'Você não tem mais permissão para este relatório.';
  }
  return 'Não foi possível gerar o arquivo. Tente novamente.';
}

/**
 * Falha definitiva: marca FAILED (só se ainda está PENDING/PROCESSING) e notifica REPORT_FAILED.
 * Usa o cliente com tenant do contexto do job.
 */
export async function failExport(
  ctx: RequestContext,
  exportId: string,
  message: string,
): Promise<void> {
  const db = getTenantPrisma(ctx);
  const row = await db.reportExport.findFirst({
    where: { id: exportId },
    select: { type: true, format: true, requestedById: true },
  });
  if (!row) return;
  const events = await db.$transaction(async (tx) => {
    const { count } = await tx.reportExport.updateMany({
      where: { id: exportId, status: { in: ['PENDING', 'PROCESSING'] } },
      data: { status: 'FAILED', error: message },
    });
    if (count === 0) return [];
    return insertNotifications(tx, ctx.brokerageId, [
      {
        userId: row.requestedById,
        type: 'REPORT_FAILED',
        title: 'Falha no relatório',
        body: `Não foi possível gerar o relatório de ${REPORT_TYPE_LABELS[row.type].toLowerCase()} (${row.format}): ${message}`,
        link: `/reports?tab=exports&exportId=${exportId}`,
        dedupeKey: `report-failed:${exportId}`,
      },
    ]);
  });
  await publishNotifications(events);
}
