// Jobs periódicos da fila maintenance (PRD, seção 10.3).
import type { Job } from 'bullmq';
import type { Logger } from '../../core/logger.js';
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
 * Jobs filhos por corretora. As regras de cada um (expirar apólices e propostas, marcar parcelas
 * vencidas, criar renovações) chegam com os serviços dos módulos nas próximas sprints; até lá o
 * processor só monta o contexto de sistema e registra a execução.
 */
export async function processTenantMaintenance(
  job: Job<TenantSystemJobPayload>,
  log: Logger,
): Promise<{ job: TenantMaintenanceJob; skipped: true }> {
  const ctx = systemContext(job.data.brokerageId, job.id ?? 'sem-id');
  log.info(
    { job: job.name, brokerageId: ctx.brokerageId },
    'job de manutenção sem ação nesta versão',
  );
  return { job: job.name as TenantMaintenanceJob, skipped: true };
}

/** Jobs de plataforma (limpezas e destrave de IA), implementados com os módulos correspondentes. */
export async function processPlatformMaintenance(
  job: Job,
  log: Logger,
): Promise<{ job: PlatformMaintenanceJob; skipped: true }> {
  log.info({ job: job.name }, 'job de manutenção sem ação nesta versão');
  return { job: job.name as PlatformMaintenanceJob, skipped: true };
}
