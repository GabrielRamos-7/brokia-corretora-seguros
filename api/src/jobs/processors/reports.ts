// Job `reports.export` (PRD, seção 10.2): gera o arquivo de uma exportação pedida pela API.
// 2 tentativas com backoff fixo de 30 s; jobId `report-<exportId>`. Erros de regra (permissão
// perdida, limite de linhas, usuário sem acesso) são definitivos. Na falha definitiva o pedido vira
// FAILED e quem pediu recebe REPORT_FAILED; o sucesso notifica REPORT_READY (no serviço).
import { UnrecoverableError, type Job } from 'bullmq';
import type { Logger } from '../../core/logger.js';
import * as reportsService from '../../modules/reports/reports.service.js';
import { AppError } from '../../shared/errors/domain-errors.js';
import { buildJobContext, systemContext } from '../context.js';
import type { JobPayloads } from '../queues.js';

export async function processReportExport(
  job: Job<JobPayloads['reports.export']>,
  log: Logger,
): Promise<reportsService.RunExportResult> {
  const { brokerageId, exportId } = job.data;
  const jobId = job.id ?? `report-${exportId}`;
  // Marcar a falha não depende do usuário: usa o contexto de sistema da corretora.
  const fail = (message: string) =>
    reportsService.failExport(systemContext(brokerageId, jobId), exportId, message);

  let ctx;
  try {
    ctx = await buildJobContext(job.data, jobId);
  } catch (error) {
    await fail('Você não tem mais acesso a esta corretora.');
    throw error;
  }

  try {
    const result = await reportsService.runExport(ctx, exportId);
    log.info({ exportId, ...result }, 'exportação processada');
    return result;
  } catch (error) {
    const rule = error instanceof AppError || error instanceof UnrecoverableError;
    const lastAttempt = job.attemptsMade + 1 >= (job.opts.attempts ?? 1);
    if (rule || lastAttempt) {
      await fail(reportsService.exportFailureMessage(error));
      if (error instanceof AppError) throw new UnrecoverableError(error.message);
    }
    throw error;
  }
}
