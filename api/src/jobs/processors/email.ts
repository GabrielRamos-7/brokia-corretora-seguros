// Processor email.send: renderiza o template e envia pelo transporte configurado (PRD, seção 10.2).
import { UnrecoverableError, type Job } from 'bullmq';
import { env } from '../../core/config/env.js';
import type { Logger } from '../../core/logger.js';
import { getResend } from '../../shared/email/resend-client.js';
import { isEmailTemplateName, renderEmail } from '../../shared/email/templates/index.js';
import type { EmailSendPayload } from '../queues.js';

export interface EmailSendResult {
  transport: 'resend' | 'log';
  messageId: string | null;
}

/** Mascara o endereço no log: "fulano@dominio.com" → "fu***@dominio.com". */
export function maskEmail(address: string): string {
  const [user = '', domain = ''] = address.split('@');
  return `${user.slice(0, 2)}***@${domain}`;
}

export async function processEmailSend(
  job: Job<EmailSendPayload>,
  log: Logger,
): Promise<EmailSendResult> {
  const { template, to, data, idempotencyKey } = job.data;
  if (!isEmailTemplateName(template)) {
    throw new UnrecoverableError(`Template de e-mail desconhecido: ${String(template)}`);
  }

  let rendered;
  try {
    rendered = renderEmail(template, data as never);
  } catch (error) {
    // Dados inválidos para o template (ex.: URL malformada) não melhoram com nova tentativa.
    throw new UnrecoverableError(
      `Falha ao montar o e-mail ${template}: ${(error as Error).message}`,
    );
  }

  if (env.EMAIL_TRANSPORT === 'log') {
    // Só em desenvolvimento (proibido em produção pelo env.ts): imprime o e-mail no log.
    log.info(
      { transport: 'log', template, to, subject: rendered.subject, text: rendered.text },
      'e-mail (transporte log)',
    );
    return { transport: 'log', messageId: null };
  }

  let resend;
  try {
    resend = getResend();
  } catch (error) {
    throw new UnrecoverableError((error as Error).message);
  }

  const { data: sent, error } = await resend.emails.send(
    {
      from: env.EMAIL_FROM,
      to,
      subject: rendered.subject,
      html: rendered.html,
      text: rendered.text,
    },
    { idempotencyKey },
  );
  if (error) {
    const status = error.statusCode ?? 0;
    if (status >= 400 && status < 500 && status !== 429) {
      throw new UnrecoverableError(`Resend rejeitou o e-mail: ${error.name} (${status})`);
    }
    throw new Error(`Falha temporária no Resend: ${error.name} (${status || 'sem status'})`);
  }
  log.info({ template, to: maskEmail(to), messageId: sent.id }, 'e-mail enviado');
  return { transport: 'resend', messageId: sent.id };
}
