// E-mail de convite (PRD, seção 8.2). Cada validade nova (criação ou reenvio) gera outra chave
// de idempotência, então o reenvio sempre manda um e-mail novo.
import { isTenantRole, ROLE_LABELS } from '@brokia/shared';
import { env } from '../../core/config/env.js';
import { formatDateOnly } from '../date/date.js';
import { enqueueEmail } from './email.service.js';

export interface InvitationEmailInput {
  invitationId: string;
  email: string;
  role: string;
  brokerageId: string;
  brokerageName: string;
  inviterUserId: string;
  inviterName: string;
  expiresAt: Date;
}

/** Link público do convite no frontend. */
export function invitationUrl(invitationId: string): string {
  return `${env.APP_URL}/invite/${invitationId}`;
}

/** Enfileira o e-mail e devolve o id do job. */
export function enqueueInvitationEmail(input: InvitationEmailInput): Promise<string> {
  return enqueueEmail({
    brokerageId: input.brokerageId,
    userId: input.inviterUserId,
    template: 'invitation',
    to: input.email,
    data: {
      inviterName: input.inviterName,
      brokerageName: input.brokerageName,
      roleLabel: isTenantRole(input.role) ? ROLE_LABELS[input.role] : input.role,
      url: invitationUrl(input.invitationId),
      expiresAt: formatDateOnly(input.expiresAt),
    },
    idempotencyKey: `invitation:${input.invitationId}:${input.expiresAt.getTime()}`,
  });
}
