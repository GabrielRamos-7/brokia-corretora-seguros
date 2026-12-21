// Processo do scheduler: registra os Job Schedulers de forma idempotente e fica vivo
// (PRD, seção 10.3). Rodar duas vezes nunca duplica schedulers: upsert por id + remoção dos
// que não estão mais na lista.
import { createLogger } from '../core/logger.js';
import { basePrisma } from '../shared/db/base-prisma.js';
import { closeQueues, getQueue, JOB_OPTIONS, RETENTION } from '../shared/queues/queues.js';
import { closeRedisConnections } from '../shared/redis/redis.js';
import type { JobName, JobPayloads, TenantMaintenanceJob } from './queues.js';

export const SCHEDULER_TZ = 'America/Sao_Paulo';

interface SchedulerDefinition {
  id: string;
  pattern: string;
  name: JobName;
  data: JobPayloads[JobName];
}

const fanout = (
  id: string,
  pattern: string,
  childJob: TenantMaintenanceJob,
): SchedulerDefinition => ({
  id,
  pattern,
  name: 'maintenance.fanout',
  data: { brokerageId: null, userId: null, actor: 'system', childJob },
});

const platform = (id: string, pattern: string, name: JobName): SchedulerDefinition => ({
  id,
  pattern,
  name,
  data: { brokerageId: null, userId: null, actor: 'system' },
});

export const SCHEDULERS: SchedulerDefinition[] = [
  fanout('policies-expire', '15 0 * * *', 'policies.expire'),
  fanout('proposals-expire', '20 0 * * *', 'proposals.expire'),
  fanout('installments-overdue', '30 0 * * *', 'installments.mark-overdue'),
  fanout('renewals-scan', '0 6 * * *', 'renewals.scan'),
  platform('sessions-cleanup', '0 3 * * *', 'sessions.cleanup'),
  platform('maintenance-cleanup', '30 3 * * *', 'maintenance.cleanup'),
  platform('ai-stale-unlock', '*/10 * * * *', 'ai.stale-unlock'),
];

const logger = createLogger('scheduler');
const queue = getQueue('maintenance');

async function register(): Promise<void> {
  for (const s of SCHEDULERS) {
    await queue.upsertJobScheduler(
      s.id,
      { pattern: s.pattern, tz: SCHEDULER_TZ },
      { name: s.name, data: s.data, opts: { ...RETENTION, ...JOB_OPTIONS[s.name] } },
    );
  }
  const wanted = new Set(SCHEDULERS.map((s) => s.id));
  const existing = await queue.getJobSchedulers(0, -1, true);
  let removed = 0;
  for (const scheduler of existing) {
    if (scheduler.key && !wanted.has(scheduler.key)) {
      await queue.removeJobScheduler(scheduler.key);
      removed += 1;
    }
  }
  const total = await queue.getJobSchedulersCount();
  logger.info(
    { registered: SCHEDULERS.length, removed, total, tz: SCHEDULER_TZ },
    'schedulers registrados',
  );
}

let shuttingDown = false;
async function shutdown(signal: NodeJS.Signals): Promise<void> {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info({ signal }, 'encerrando o scheduler');
  await closeQueues();
  await Promise.allSettled([closeRedisConnections(), basePrisma.$disconnect()]);
  process.exit(0);
}

process.once('SIGTERM', (signal) => void shutdown(signal));
process.once('SIGINT', (signal) => void shutdown(signal));

try {
  await register();
  // A conexão da fila mantém o processo vivo; os jobs são criados pelo próprio BullMQ no horário.
} catch (error) {
  logger.fatal({ err: error }, 'falha ao registrar os schedulers');
  await closeQueues();
  await closeRedisConnections();
  process.exit(1);
}
