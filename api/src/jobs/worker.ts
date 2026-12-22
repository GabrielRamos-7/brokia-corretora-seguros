// Processo do worker: um Worker do BullMQ por fila (PRD, seção 10.1). Também registra os jobs
// periódicos ao iniciar (D-94).
import { UnrecoverableError, Worker, type Job } from 'bullmq';
import { createLogger, type Logger } from '../core/logger.js';
import { logContextStorage } from '../core/hooks/log-context.js';
import { basePrisma } from '../shared/db/base-prisma.js';
import { closeQueues } from '../shared/queues/queues.js';
import { closeRedisConnections, createRedisConnection } from '../shared/redis/redis.js';
import { processEmailSend } from './processors/email.js';
import { processReportExport } from './processors/reports.js';
import {
  processFanout,
  processPlatformMaintenance,
  processTenantMaintenance,
} from './processors/maintenance.js';
import {
  PLATFORM_MAINTENANCE_JOBS,
  QUEUE_NAMES,
  QUEUE_PREFIX,
  TENANT_MAINTENANCE_JOBS,
  type JobName,
  type QueueName,
} from './queues.js';
import { registerSchedulers } from './schedulers.js';

// stop_grace_period do worker no stack é 60 s: 55 s para concluir jobs ativos.
const SHUTDOWN_TIMEOUT_MS = 55_000;

const CONCURRENCY: Record<QueueName, number> = {
  email: 5,
  ai: 2,
  reports: 2,
  maintenance: 1,
};

type Handler = (job: Job, log: Logger) => Promise<unknown>;

const notYetAvailable: Handler = async (job) => {
  throw new UnrecoverableError(`Processing of ${job.name} is not available in this version yet.`);
};

const HANDLERS: Record<JobName, Handler> = {
  'email.send': processEmailSend as Handler,
  'ai.summary': notYetAvailable,
  'reports.export': processReportExport as Handler,
  'maintenance.fanout': processFanout as Handler,
  ...Object.fromEntries(
    TENANT_MAINTENANCE_JOBS.map((n) => [n, processTenantMaintenance as Handler]),
  ),
  ...Object.fromEntries(PLATFORM_MAINTENANCE_JOBS.map((n) => [n, processPlatformMaintenance])),
} as Record<JobName, Handler>;

const logger = createLogger('worker');

function runJob(job: Job): Promise<unknown> {
  const data = (job.data ?? {}) as { brokerageId?: string | null; userId?: string | null };
  const store = {
    jobId: job.id,
    ...(data.brokerageId ? { brokerageId: data.brokerageId } : {}),
    ...(data.userId ? { userId: data.userId } : {}),
  };
  return logContextStorage.run(store, async () => {
    const log = logger.child({
      queue: job.queueName,
      job: job.name,
      attempt: job.attemptsMade + 1,
    });
    const handler = HANDLERS[job.name as JobName];
    if (!handler) throw new UnrecoverableError(`Unknown job: ${job.name}`);
    const startedAt = Date.now();
    log.info('job iniciado');
    const result = await handler(job, log);
    log.info({ durationMs: Date.now() - startedAt }, 'job concluído');
    return result;
  });
}

const workers = QUEUE_NAMES.map((name) => {
  const worker = new Worker(name, runJob, {
    connection: createRedisConnection('bullmq'),
    prefix: QUEUE_PREFIX,
    concurrency: CONCURRENCY[name],
  });
  worker.on('failed', (job, error) => {
    const attempts = job?.opts.attempts ?? 1;
    const final = error instanceof UnrecoverableError || (job?.attemptsMade ?? 0) >= attempts;
    logger[final ? 'error' : 'warn'](
      {
        queue: name,
        job: job?.name,
        jobId: job?.id,
        brokerageId: job?.data?.brokerageId ?? undefined,
        attemptsMade: job?.attemptsMade,
        attempts,
        final,
        err: error,
      },
      final ? 'job falhou definitivamente' : 'job falhou; nova tentativa agendada',
    );
  });
  worker.on('error', (error) => logger.error({ queue: name, err: error }, 'erro no worker'));
  return worker;
});

logger.info({ queues: QUEUE_NAMES }, 'worker iniciado');

try {
  await registerSchedulers(logger);
} catch (error) {
  // Sem os schedulers os jobs periódicos não rodam: falha alto para o orquestrador reiniciar.
  logger.fatal({ err: error }, 'falha ao registrar os schedulers');
  await Promise.allSettled(workers.map((w) => w.close()));
  await closeQueues();
  await closeRedisConnections();
  process.exit(1);
}

let shuttingDown = false;
async function shutdown(signal: NodeJS.Signals): Promise<void> {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info({ signal }, 'encerrando o worker: aguardando jobs em andamento');
  const timer = setTimeout(() => {
    logger.error('encerramento excedeu 55 s; saindo à força (jobs ativos voltam para a fila)');
    process.exit(1);
  }, SHUTDOWN_TIMEOUT_MS);
  timer.unref();
  await Promise.allSettled(workers.map((w) => w.close()));
  await closeQueues();
  await Promise.allSettled([closeRedisConnections(), basePrisma.$disconnect()]);
  logger.info('worker encerrado');
  process.exit(0);
}

process.once('SIGTERM', (signal) => void shutdown(signal));
process.once('SIGINT', (signal) => void shutdown(signal));
