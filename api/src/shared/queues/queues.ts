// Instâncias de Queue (produtores) e enqueue tipado, com tentativas e retenção da seção 10.1.
import { Queue, type JobsOptions } from 'bullmq';
import {
  JOB_QUEUE,
  QUEUE_NAMES,
  QUEUE_PREFIX,
  type JobName,
  type JobPayloads,
  type QueueName,
} from '../../jobs/queues.js';
import { createRedisConnection } from '../redis/redis.js';

/** Retenção comum: completos por 24 h (máx. 1000), falhos por 7 dias. */
export const RETENTION = {
  removeOnComplete: { age: 86_400, count: 1_000 },
  removeOnFail: { age: 604_800 },
} as const satisfies Pick<JobsOptions, 'removeOnComplete' | 'removeOnFail'>;

/** Tentativas e backoff por job (PRD, seção 10.2). */
export const JOB_OPTIONS: Record<JobName, Pick<JobsOptions, 'attempts' | 'backoff'>> = {
  'email.send': { attempts: 5, backoff: { type: 'exponential', delay: 30_000 } },
  'ai.summary': { attempts: 2, backoff: { type: 'fixed', delay: 60_000 } },
  'reports.export': { attempts: 2, backoff: { type: 'fixed', delay: 30_000 } },
  'commissions.batch-generate': { attempts: 3, backoff: { type: 'exponential', delay: 30_000 } },
  'maintenance.fanout': { attempts: 3, backoff: { type: 'exponential', delay: 60_000 } },
  'policies.expire': { attempts: 3, backoff: { type: 'exponential', delay: 60_000 } },
  'proposals.expire': { attempts: 3, backoff: { type: 'exponential', delay: 60_000 } },
  'installments.mark-overdue': { attempts: 3, backoff: { type: 'exponential', delay: 60_000 } },
  'renewals.scan': { attempts: 3, backoff: { type: 'exponential', delay: 60_000 } },
  'sessions.cleanup': { attempts: 3, backoff: { type: 'exponential', delay: 60_000 } },
  'maintenance.cleanup': { attempts: 3, backoff: { type: 'exponential', delay: 60_000 } },
  'ai.stale-unlock': { attempts: 1 },
};

let connection: ReturnType<typeof createRedisConnection> | undefined;
const queues = new Map<QueueName, Queue>();

/** Fila (produtor) compartilhada pelo processo; criada sob demanda. */
export function getQueue(name: QueueName): Queue {
  let queue = queues.get(name);
  if (!queue) {
    connection ??= createRedisConnection('bullmq');
    queue = new Queue(name, {
      connection,
      prefix: QUEUE_PREFIX,
      defaultJobOptions: { ...RETENTION },
    });
    queues.set(name, queue);
  }
  return queue;
}

export function getAllQueues(): Queue[] {
  return QUEUE_NAMES.map(getQueue);
}

export interface EnqueueOptions {
  /** Id determinístico (use buildJobId): um job com o mesmo id não é duplicado. */
  jobId?: string;
  delay?: number;
}

/** Enfileira um job com as opções padrão do seu tipo. Retorna o id do job. */
export async function enqueue<J extends JobName>(
  name: J,
  data: JobPayloads[J],
  options: EnqueueOptions = {},
): Promise<string> {
  const queue = getQueue(JOB_QUEUE[name]);
  const job = await queue.add(name, data, {
    ...RETENTION,
    ...JOB_OPTIONS[name],
    ...(options.jobId ? { jobId: options.jobId } : {}),
    ...(options.delay ? { delay: options.delay } : {}),
  });
  if (!job.id) throw new Error(`O BullMQ não devolveu id para o job ${name}.`);
  return job.id;
}

export async function closeQueues(): Promise<void> {
  await Promise.allSettled([...queues.values()].map((q) => q.close()));
  queues.clear();
  connection = undefined;
}
