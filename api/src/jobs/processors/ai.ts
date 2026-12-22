// Job `ai.summary` (PRD, seções 10.2 e 11.2): gera o resumo pedido pela API. 2 tentativas com
// backoff fixo de 60 s. Erros de regra (registro excluído, acesso perdido, IA não configurada)
// são definitivos. Na falha definitiva o resumo vira FAILED e quem pediu recebe AI_SUMMARY_FAILED.
// Os logs só levam métricas (tokens, duração); nunca o prompt nem a resposta.
import { UnrecoverableError, type Job } from 'bullmq';
import type { Logger } from '../../core/logger.js';
import * as aiService from '../../modules/ai/ai.service.js';
import { AiNotConfiguredError } from '../../modules/ai/model.js';
import { AppError } from '../../shared/errors/domain-errors.js';
import { buildJobContext, systemContext } from '../context.js';
import type { JobPayloads } from '../queues.js';

export async function processAiSummary(
  job: Job<JobPayloads['ai.summary']>,
  log: Logger,
): Promise<aiService.SummaryRunResult> {
  const { brokerageId, entityType, entityId } = job.data;
  const jobId = job.id ?? `ai-summary-${entityType}-${entityId}`;
  const fail = (message: string) =>
    aiService.failSummary(systemContext(brokerageId ?? '', jobId), entityType, entityId, message);

  let ctx;
  try {
    ctx = await buildJobContext(job.data, jobId);
  } catch (error) {
    await fail('Você não tem mais acesso a esta corretora.');
    throw error;
  }

  try {
    const result = await aiService.runSummary(ctx, entityType, entityId);
    log.info({ entityType, ...result }, 'resumo com IA processado');
    return result;
  } catch (error) {
    const rule = error instanceof AppError || error instanceof AiNotConfiguredError;
    const lastAttempt = job.attemptsMade + 1 >= (job.opts.attempts ?? 1);
    log.warn(
      { entityType, errorName: error instanceof Error ? error.name : 'unknown', lastAttempt },
      'falha ao gerar resumo com IA',
    );
    if (rule || lastAttempt) {
      await fail(aiService.summaryFailureMessage(error));
      if (rule) throw new UnrecoverableError(error instanceof Error ? error.message : 'rule');
    }
    throw error;
  }
}
