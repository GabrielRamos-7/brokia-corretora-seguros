// Reconstrói o contexto de um job antes de chamar qualquer serviço (PRD, seção 5.4.5).
import { UnrecoverableError } from 'bullmq';
import type { RequestContext } from '../shared/context/request-context.js';
import { resolveUserContext } from '../shared/context/resolve-user-context.js';
import { AppError } from '../shared/errors/domain-errors.js';

/** Contexto de sistema para jobs periódicos e seed, sempre escopado a uma corretora. */
export function systemContext(brokerageId: string, jobId: string): RequestContext {
  if (!brokerageId) throw new UnrecoverableError('Job has no brokerageId.');
  return {
    requestId: `job:${jobId}`,
    actor: 'system',
    userId: null,
    brokerageId,
    role: 'system',
    agentId: null,
    producerId: null,
    isSuperadmin: false,
    ip: null,
    userAgent: null,
  };
}

/**
 * Contexto do job: sistema (userId null) ou o usuário que disparou, com as mesmas verificações
 * do hook HTTP (membership, papel, vínculos e status da corretora). Se o usuário perdeu o acesso
 * entre o disparo e a execução, o job falha sem novas tentativas.
 */
export async function buildJobContext(
  data: { brokerageId: string | null; userId: string | null },
  jobId: string,
): Promise<RequestContext> {
  if (!data.brokerageId) throw new UnrecoverableError('Job has no brokerageId.');
  if (data.userId === null) return systemContext(data.brokerageId, jobId);
  try {
    return await resolveUserContext({
      userId: data.userId,
      brokerageId: data.brokerageId,
      requestId: `job:${jobId}`,
    });
  } catch (error) {
    if (error instanceof AppError) {
      throw new UnrecoverableError(`User has no access to run the job: ${error.message}`);
    }
    throw error;
  }
}
