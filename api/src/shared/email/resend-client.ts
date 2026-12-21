// Cliente do Resend, criado sob demanda (só o worker envia e-mails).
import { Resend } from 'resend';
import { env } from '../../core/config/env.js';

let client: Resend | undefined;

/** Lança erro se a chave não estiver configurada; o processor trata como falha definitiva. */
export function getResend(): Resend {
  if (!env.RESEND_API_KEY) {
    throw new Error('RESEND_API_KEY não configurada (use EMAIL_TRANSPORT=log em desenvolvimento).');
  }
  client ??= new Resend(env.RESEND_API_KEY);
  return client;
}
