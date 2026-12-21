// E-mails são SEMPRE assíncronos: serviços chamam enqueueEmail e o worker envia (PRD, seção 10.2).
import { z } from 'zod';
import { buildJobId, type EmailSendPayload } from '../../jobs/queues.js';
import { enqueue } from '../queues/queues.js';

const emailSchema = z.email();

/**
 * Enfileira um e-mail. O mesmo `idempotencyKey` nunca gera dois envios: ele vira o jobId do
 * BullMQ (enquanto o job estiver retido) e a chave de idempotência do Resend (24 h).
 *
 * Exemplos de chave: `verify-email:<userId>:<tokenHash>`, `invitation:<invitationId>:<sendCount>`.
 */
export async function enqueueEmail(payload: EmailSendPayload): Promise<string> {
  if (!emailSchema.safeParse(payload.to).success) {
    throw new Error(`Invalid email recipient for the ${payload.template} template.`);
  }
  if (!payload.idempotencyKey || payload.idempotencyKey.length > 200) {
    throw new Error('idempotencyKey is required and up to 200 characters.');
  }
  return enqueue('email.send', payload, { jobId: buildJobId('email', payload.idempotencyKey) });
}
