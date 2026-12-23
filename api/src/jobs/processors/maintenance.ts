// Jobs periódicos da fila maintenance (PRD, seção 10.3).
import { UnrecoverableError, type Job } from 'bullmq';
import type { Logger } from '../../core/logger.js';
import { unlockStaleSummaries } from '../../modules/ai/ai.service.js';
import * as installmentsService from '../../modules/policies/installments.service.js';
import * as policiesService from '../../modules/policies/policies.service.js';
import * as proposalsService from '../../modules/proposals/proposals.service.js';
import * as renewalsService from '../../modules/renewals/renewals.service.js';
import { todayInSaoPaulo } from '../../shared/date/date.js';
import { basePrisma } from '../../shared/db/base-prisma.js';
import { enqueue } from '../../shared/queues/queues.js';
import {
  buildJobId,
  type FanoutPayload,
  type PlatformMaintenanceJob,
  type TenantMaintenanceJob,
  type TenantSystemJobPayload,
} from '../queues.js';
import { systemContext } from '../context.js';
import {
  runMaintenanceCleanup,
  runSessionsCleanup,
  type CleanupResult,
  type SessionsCleanupResult,
} from './cleanup.js';

/** Lista as corretoras ACTIVE e enfileira um job filho por corretora. */
export async function processFanout(
  job: Job<FanoutPayload>,
  log: Logger,
): Promise<{ childJob: TenantMaintenanceJob; enqueued: number }> {
  const { childJob } = job.data;
  // PLATFORM-SCOPE: scheduler — lista as corretoras ativas para distribuir o trabalho
  const brokerages = await basePrisma.brokerage.findMany({
    where: { status: 'ACTIVE' },
    select: { id: true },
    orderBy: { createdAt: 'asc' },
  });
  const runId = job.id ?? String(job.timestamp);
  for (const { id } of brokerages) {
    // jobId por execução + corretora: reprocessar o pai não duplica filhos.
    await enqueue(
      childJob,
      { brokerageId: id, userId: null, actor: 'system' },
      { jobId: buildJobId(childJob, id, runId) },
    );
  }
  log.info({ childJob, enqueued: brokerages.length }, 'jobs filhos enfileirados');
  return { childJob, enqueued: brokerages.length };
}

/**
 * Jobs filhos por corretora (PRD, seção 10.3), com o contexto de sistema da corretora. Todos são
 * idempotentes: escritas com `updateMany` condicional, `unique` ou `dedupeKey`.
 */
export async function processTenantMaintenance(
  job: Job<TenantSystemJobPayload>,
  log: Logger,
): Promise<{ job: TenantMaintenanceJob } & Record<string, number | string>> {
  const ctx = systemContext(job.data.brokerageId, job.id ?? 'sem-id');
  const name = job.name as TenantMaintenanceJob;
  const today = todayInSaoPaulo();
  let result: Record<string, number>;
  switch (name) {
    case 'policies.expire':
      result = { expired: await policiesService.expireDue(ctx, today) };
      break;
    case 'proposals.expire':
      result = { expired: await proposalsService.expireDue(ctx, today) };
      break;
    case 'installments.mark-overdue':
      result = await installmentsService.markOverdueAndNotify(ctx, today);
      break;
    case 'renewals.scan':
      result = await renewalsService.runScan(ctx, today);
      break;
    default:
      throw new UnrecoverableError(`Unknown maintenance job: ${String(name)}`);
  }
  log.info({ job: name, brokerageId: ctx.brokerageId, today, ...result }, 'manutenção concluída');
  return { job: name, today, ...result };
}

/** Jobs de plataforma: rodam uma vez, sobre todas as corretoras (sem fan-out). */
export async function processPlatformMaintenance(
  job: Job,
  log: Logger,
): Promise<
  { job: PlatformMaintenanceJob; unlocked?: number } & Partial<CleanupResult> &
    Partial<SessionsCleanupResult>
> {
  const name = job.name as PlatformMaintenanceJob;
  if (name === 'sessions.cleanup') return { job: name, ...(await runSessionsCleanup(log)) };
  if (name === 'maintenance.cleanup') return { job: name, ...(await runMaintenanceCleanup(log)) };
  if (name === 'ai.stale-unlock') return { job: name, ...(await unlockStaleSummaries(log)) };
  throw new UnrecoverableError(`Unknown platform maintenance job: ${String(name)}`);
}
