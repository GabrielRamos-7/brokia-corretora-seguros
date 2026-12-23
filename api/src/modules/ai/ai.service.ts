// Resumos com IA (PRD, seções 9.18 e 11.2). O pedido é assíncrono: a API reserva o resumo
// (PENDING) e enfileira `ai.summary`; o job gera o texto e notifica quem pediu. Só um resumo em
// andamento por registro: o pedido repetido recebe 409, a não ser que o anterior esteja parado há
// mais de 15 minutos (aí é retomado).
import type { AiSummaryEntity, AiSummaryRequested } from '@brokia/shared';
import type { Logger } from '../../core/logger.js';
import { audit } from '../../shared/audit/audit.service.js';
import { assertCan } from '../../shared/auth/assert-can.js';
import type { RequestContext } from '../../shared/context/request-context.js';
import { basePrisma } from '../../shared/db/base-prisma.js';
import { getTenantPrisma, type TenantTx } from '../../shared/db/tenant-prisma.js';
import { AppError, ConflictError, ForbiddenError } from '../../shared/errors/domain-errors.js';
import { publishNotifications } from '../../shared/notifications/notifications.publisher.js';
import { enqueue, getQueue } from '../../shared/queues/queues.js';
import { buildJobId } from '../../jobs/queues.js';
import { systemContext } from '../../jobs/context.js';
import { insertNotifications } from '../notifications/notifications.service.js';
import { AiNotConfiguredError } from './model.js';
import { generateSummary, loadRecord } from './summary.js';

export const SUMMARY_IN_PROGRESS = 'A summary is already being generated for this record.';
/** Pedido parado há mais que isto pode ser retomado (e o job ai.stale-unlock o marca FAILED). */
export const STALE_AFTER_MS = 15 * 60_000;

const GENERIC_FAILURE = 'Não foi possível gerar o resumo agora. Tente novamente em alguns minutos.';
const STALE_FAILURE = 'Tempo de processamento excedido.';

/** "do cliente", "da apólice"… (concordância nas notificações). */
const OF_ENTITY: Record<AiSummaryEntity, string> = {
  CLIENT: 'do cliente',
  PROPOSAL: 'da proposta',
  POLICY: 'da apólice',
  CLAIM: 'do sinistro',
  DEAL: 'da negociação',
};

/** Link da tela de detalhe do registro (notificações). */
export function recordLink(entityType: AiSummaryEntity, entityId: string): string {
  switch (entityType) {
    case 'CLIENT':
      return `/clients/${entityId}`;
    case 'PROPOSAL':
      return `/proposals/${entityId}`;
    case 'POLICY':
      return `/policies/${entityId}`;
    case 'CLAIM':
      return `/claims/${entityId}`;
    case 'DEAL':
      return `/crm/deals/${entityId}`;
  }
}

/** Mensagem de falha gravada no resumo (pt-BR, sem detalhes internos). */
export function summaryFailureMessage(error: unknown): string {
  if (error instanceof AiNotConfiguredError) {
    return 'O assistente de IA não está configurado neste ambiente.';
  }
  if (error instanceof AppError) {
    if (error.statusCode === 404) return 'O registro não existe mais ou saiu do seu acesso.';
    if (error.statusCode === 403) return 'Você não tem mais permissão para este registro.';
  }
  return GENERIC_FAILURE;
}

/**
 * Pede um resumo (202). Permissão `ai:summary` + leitura do próprio registro (o service do
 * registro aplica papel e escopo de carteira: fora do escopo → 404).
 */
export async function requestSummary(
  ctx: RequestContext,
  entityType: AiSummaryEntity,
  entityId: string,
): Promise<AiSummaryRequested> {
  assertCan(ctx, 'ai', 'summary');
  const userId = ctx.userId;
  if (!userId) throw new ForbiddenError();
  await loadRecord(ctx, entityType, entityId);

  const db = getTenantPrisma(ctx);
  const now = new Date();
  /** Pedido aceito: auditoria `ai_summary.request` na transação da reserva. */
  const recordRequest = async (tx: TenantTx) => {
    await audit.record(tx, ctx, {
      action: 'ai_summary.request',
      entityType: entityType.toLowerCase(),
      entityId,
    });
    return true;
  };
  const reserved = await db.$transaction(async (tx) => {
    const created = await tx.aiSummary.createMany({
      data: [
        {
          brokerageId: ctx.brokerageId,
          entityType,
          entityId,
          status: 'PENDING',
          requestedAt: now,
          requestedById: ctx.userId,
        },
      ],
      skipDuplicates: true,
    });
    if (created.count === 1) return recordRequest(tx);
    // Já existe: só reabre se terminou (COMPLETED/FAILED) ou se está parado há mais de 15 min.
    const { count } = await tx.aiSummary.updateMany({
      where: {
        entityType,
        entityId,
        OR: [
          { status: { in: ['COMPLETED', 'FAILED'] } },
          {
            status: { in: ['PENDING', 'PROCESSING'] },
            OR: [
              { requestedAt: null },
              { requestedAt: { lt: new Date(now.getTime() - STALE_AFTER_MS) } },
            ],
          },
        ],
      },
      data: { status: 'PENDING', requestedAt: now, requestedById: ctx.userId, error: null },
    });
    return count === 1 ? recordRequest(tx) : false;
  });
  if (!reserved) throw new ConflictError(SUMMARY_IN_PROGRESS);

  try {
    const jobId = await enqueue(
      'ai.summary',
      { brokerageId: ctx.brokerageId, userId, entityType, entityId },
      { jobId: buildJobId('ai-summary', entityType, entityId, String(now.getTime())) },
    );
    return { jobId, status: 'PENDING' };
  } catch (error) {
    // Sem fila o pedido nunca seria processado: não deixa o registro preso em PENDING.
    await db.aiSummary.updateMany({
      where: { entityType, entityId, status: 'PENDING', requestedAt: now },
      data: { status: 'FAILED', error: GENERIC_FAILURE },
    });
    throw error;
  }
}

/** Marca PROCESSING. Devolve false quando o pedido não está mais pendente (nada a fazer). */
export async function startSummary(
  ctx: RequestContext,
  entityType: AiSummaryEntity,
  entityId: string,
): Promise<boolean> {
  const { count } = await getTenantPrisma(ctx).aiSummary.updateMany({
    where: { entityType, entityId, status: { in: ['PENDING', 'PROCESSING'] } },
    data: { status: 'PROCESSING' },
  });
  return count === 1;
}

export interface SummaryRunResult {
  status: 'completed' | 'skipped';
  inputTokens?: number | null;
  outputTokens?: number | null;
  durationMs?: number;
}

/** Corpo do job `ai.summary`: gera, grava COMPLETED e notifica AI_SUMMARY_COMPLETED. */
export async function runSummary(
  ctx: RequestContext,
  entityType: AiSummaryEntity,
  entityId: string,
): Promise<SummaryRunResult> {
  if (!(await startSummary(ctx, entityType, entityId))) return { status: 'skipped' };

  const startedAt = Date.now();
  const result = await generateSummary(ctx, entityType, entityId);
  const db = getTenantPrisma(ctx);
  const of = OF_ENTITY[entityType];

  const events = await db.$transaction(async (tx) => {
    const row = await tx.aiSummary.findFirst({
      where: { entityType, entityId },
      select: { requestedById: true },
    });
    const { count } = await tx.aiSummary.updateMany({
      where: { entityType, entityId, status: 'PROCESSING' },
      data: { status: 'COMPLETED', content: result.markdown, generatedAt: new Date(), error: null },
    });
    if (count === 0 || !row?.requestedById) return [];
    return insertNotifications(tx, ctx.brokerageId, [
      {
        userId: row.requestedById,
        type: 'AI_SUMMARY_COMPLETED',
        title: 'Resumo com IA pronto',
        body: result.displayName
          ? `O resumo ${of} ${result.displayName} está pronto.`
          : `O resumo ${of} está pronto.`,
        link: recordLink(entityType, entityId),
        dedupeKey: `ai-summary-completed:${entityType}:${entityId}:${startedAt}`,
      },
    ]);
  });
  await publishNotifications(events);
  return {
    status: 'completed',
    inputTokens: result.inputTokens,
    outputTokens: result.outputTokens,
    durationMs: Date.now() - startedAt,
  };
}

/**
 * Falha definitiva: FAILED com mensagem genérica (só se ainda está em andamento) e
 * AI_SUMMARY_FAILED para quem pediu. Usa o contexto de sistema da corretora.
 */
export async function failSummary(
  ctx: RequestContext,
  entityType: AiSummaryEntity,
  entityId: string,
  message: string,
): Promise<boolean> {
  const db = getTenantPrisma(ctx);
  const of = OF_ENTITY[entityType];
  const events = await db.$transaction(async (tx) => {
    const row = await tx.aiSummary.findFirst({
      where: { entityType, entityId },
      select: { requestedById: true, requestedAt: true },
    });
    const { count } = await tx.aiSummary.updateMany({
      where: { entityType, entityId, status: { in: ['PENDING', 'PROCESSING'] } },
      data: { status: 'FAILED', error: message },
    });
    if (count === 0) return null;
    if (!row?.requestedById) return [];
    return insertNotifications(tx, ctx.brokerageId, [
      {
        userId: row.requestedById,
        type: 'AI_SUMMARY_FAILED',
        title: 'Falha no resumo com IA',
        body: `Não foi possível gerar o resumo ${of}: ${message}`,
        link: recordLink(entityType, entityId),
        dedupeKey: `ai-summary-failed:${entityType}:${entityId}:${row.requestedAt?.getTime() ?? 0}`,
      },
    ]);
  });
  if (events === null) return false;
  await publishNotifications(events);
  return true;
}

/**
 * Job de plataforma `ai.stale-unlock` (PRD, seção 10.3): resumos PENDING/PROCESSING há mais de
 * 15 minutos sem job ativo na fila viram FAILED ("Tempo de processamento excedido").
 */
export async function unlockStaleSummaries(log: Logger): Promise<{ unlocked: number }> {
  const cutoff = new Date(Date.now() - STALE_AFTER_MS);
  // PLATFORM-SCOPE: job de plataforma — procura resumos parados em todas as corretoras.
  const stale = await basePrisma.aiSummary.findMany({
    where: {
      status: { in: ['PENDING', 'PROCESSING'] },
      OR: [{ requestedAt: null }, { requestedAt: { lt: cutoff } }],
    },
    select: { brokerageId: true, entityType: true, entityId: true },
    take: 500,
  });
  if (stale.length === 0) return { unlocked: 0 };

  // Registros com job ainda na fila (esperando, atrasado para nova tentativa ou rodando).
  const jobs = await getQueue('ai').getJobs(['active', 'waiting', 'delayed', 'prioritized']);
  const inFlight = new Set(
    jobs
      .filter((job) => job?.name === 'ai.summary')
      .map((job) => `${job.data.brokerageId}:${job.data.entityType}:${job.data.entityId}`),
  );

  let unlocked = 0;
  for (const row of stale) {
    if (inFlight.has(`${row.brokerageId}:${row.entityType}:${row.entityId}`)) continue;
    const ctx = systemContext(row.brokerageId, 'ai-stale-unlock');
    if (await failSummary(ctx, row.entityType, row.entityId, STALE_FAILURE)) unlocked++;
  }
  log.info({ found: stale.length, unlocked }, 'resumos com IA destravados');
  return { unlocked };
}
