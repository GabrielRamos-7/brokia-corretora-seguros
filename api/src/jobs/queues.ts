// Nomes das filas, dos jobs e tipos de payload (PRD, seção 10).
// Todo payload tem brokerageId e userId; null só em jobs de sistema (actor: 'system').
import type { EmailTemplateName, EmailTemplateData } from '../shared/email/templates/index.js';

export const QUEUE_NAMES = ['email', 'ai', 'reports', 'commissions', 'maintenance'] as const;
export type QueueName = (typeof QUEUE_NAMES)[number];

/** Prefixo das chaves do BullMQ no Redis. */
export const QUEUE_PREFIX = 'brokia';

/** Job de um usuário dentro de uma corretora. */
export interface UserJobPayload {
  brokerageId: string;
  userId: string;
}

/** Job de sistema escopado a uma corretora (filhos dos jobs periódicos). */
export interface TenantSystemJobPayload {
  brokerageId: string;
  userId: null;
  actor: 'system';
}

/** Job de sistema de plataforma (sem corretora). */
export interface PlatformJobPayload {
  brokerageId: null;
  userId: null;
  actor: 'system';
}

export type EmailSendPayload = {
  [T in EmailTemplateName]: {
    brokerageId: string | null;
    userId: string | null;
    template: T;
    to: string;
    data: EmailTemplateData[T];
    idempotencyKey: string;
  };
}[EmailTemplateName];

/** Jobs filhos dos schedulers, um por corretora ativa. */
export const TENANT_MAINTENANCE_JOBS = [
  'policies.expire',
  'proposals.expire',
  'installments.mark-overdue',
  'renewals.scan',
] as const;
export type TenantMaintenanceJob = (typeof TENANT_MAINTENANCE_JOBS)[number];

/** Jobs periódicos de plataforma (sem filhos). */
export const PLATFORM_MAINTENANCE_JOBS = [
  'sessions.cleanup',
  'maintenance.cleanup',
  'ai.stale-unlock',
] as const;
export type PlatformMaintenanceJob = (typeof PLATFORM_MAINTENANCE_JOBS)[number];

/** Job "pai" que lista as corretoras ativas e enfileira um filho por corretora. */
export interface FanoutPayload extends PlatformJobPayload {
  childJob: TenantMaintenanceJob;
}

export interface JobPayloads {
  'email.send': EmailSendPayload;
  'ai.summary': UserJobPayload & { entityType: 'CLIENT' | 'POLICY' | 'CLAIM'; entityId: string };
  'reports.export': UserJobPayload & { exportId: string };
  'commissions.batch-generate': UserJobPayload & { paidFrom: string; paidTo: string };
  'maintenance.fanout': FanoutPayload;
  'policies.expire': TenantSystemJobPayload;
  'proposals.expire': TenantSystemJobPayload;
  'installments.mark-overdue': TenantSystemJobPayload;
  'renewals.scan': TenantSystemJobPayload;
  'sessions.cleanup': PlatformJobPayload;
  'maintenance.cleanup': PlatformJobPayload;
  'ai.stale-unlock': PlatformJobPayload;
}

export type JobName = keyof JobPayloads;

/** Fila de cada job. */
export const JOB_QUEUE: Record<JobName, QueueName> = {
  'email.send': 'email',
  'ai.summary': 'ai',
  'reports.export': 'reports',
  'commissions.batch-generate': 'commissions',
  'maintenance.fanout': 'maintenance',
  'policies.expire': 'maintenance',
  'proposals.expire': 'maintenance',
  'installments.mark-overdue': 'maintenance',
  'renewals.scan': 'maintenance',
  'sessions.cleanup': 'maintenance',
  'maintenance.cleanup': 'maintenance',
  'ai.stale-unlock': 'maintenance',
};

/**
 * Monta um jobId determinístico. O BullMQ recusa ":" em ids customizados, então os
 * separadores das chaves de idempotência viram "_".
 */
export function buildJobId(prefix: string, ...parts: string[]): string {
  return [prefix, ...parts].join('-').replace(/:/g, '_');
}
