// Enfileira um e-mail de teste para conferir o worker e os templates.
// Uso: pnpm --filter @brokia/api email:test -- <destinatario> [template]
//   template: verify-email (padrão) | reset-password | invitation | renewal-assigned
// Com EMAIL_TRANSPORT=log o e-mail aparece no log do worker; com resend, é enviado de verdade.
import { randomUUID } from 'node:crypto';
import { env } from '../core/config/env.js';
import { enqueueEmail } from '../shared/email/email.service.js';
import {
  EMAIL_TEMPLATE_NAMES,
  isEmailTemplateName,
  type EmailTemplateName,
} from '../shared/email/templates/index.js';
import { addDays, todayInSaoPaulo } from '../shared/date/date.js';
import { closeQueues } from '../shared/queues/queues.js';
import { closeRedisConnections } from '../shared/redis/redis.js';
import type { EmailSendPayload } from '../jobs/queues.js';

const [to, templateArg = 'verify-email'] = process.argv.slice(2).filter((a) => a !== '--');
if (!to || !isEmailTemplateName(templateArg)) {
  console.error(
    `Uso: pnpm --filter @brokia/api email:test -- <destinatario> [${EMAIL_TEMPLATE_NAMES.join(' | ')}]`,
  );
  process.exit(1);
}
const template: EmailTemplateName = templateArg;
const link = (path: string) => new URL(path, env.APP_URL).toString();

const samples: { [T in EmailTemplateName]: Extract<EmailSendPayload, { template: T }>['data'] } = {
  'verify-email': { name: 'Pessoa de Teste', url: link('/verify-email?token=teste') },
  'reset-password': { name: 'Pessoa de Teste', url: link('/reset-password?token=teste') },
  invitation: {
    inviterName: 'Pessoa de Teste',
    brokerageName: 'Corretora Exemplo',
    roleLabel: 'Produtor',
    url: link('/invite/teste'),
    expiresAt: addDays(todayInSaoPaulo(), 7),
  },
  'renewal-assigned': {
    name: 'Pessoa de Teste',
    clientName: 'Cliente Exemplo',
    policyNumber: 'AP-0001',
    insurerName: 'Seguradora Exemplo',
    dueDate: addDays(todayInSaoPaulo(), 30),
    url: link('/renewals'),
  },
};

const jobId = await enqueueEmail({
  brokerageId: null,
  userId: null,
  template,
  to,
  data: samples[template],
  idempotencyKey: `test:${template}:${randomUUID()}`,
} as EmailSendPayload);

console.log(`E-mail "${template}" enfileirado (job ${jobId}). Transporte: ${env.EMAIL_TRANSPORT}.`);
await closeQueues();
await closeRedisConnections();
