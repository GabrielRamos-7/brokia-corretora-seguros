// Registro tipado dos templates de e-mail. Cada template devolve { subject, html, text }.
import type { RenderedEmail } from './layout.js';
import { invitation, type InvitationData } from './invitation.js';
import { renewalAssigned, type RenewalAssignedData } from './renewal-assigned.js';
import { resetPassword, type ResetPasswordData } from './reset-password.js';
import { verifyEmail, type VerifyEmailData } from './verify-email.js';

export interface EmailTemplateData {
  'verify-email': VerifyEmailData;
  'reset-password': ResetPasswordData;
  invitation: InvitationData;
  'renewal-assigned': RenewalAssignedData;
}

export type EmailTemplateName = keyof EmailTemplateData;

const TEMPLATES: { [T in EmailTemplateName]: (data: EmailTemplateData[T]) => RenderedEmail } = {
  'verify-email': verifyEmail,
  'reset-password': resetPassword,
  invitation,
  'renewal-assigned': renewalAssigned,
};

export const EMAIL_TEMPLATE_NAMES = Object.keys(TEMPLATES) as EmailTemplateName[];

export function isEmailTemplateName(value: string): value is EmailTemplateName {
  return value in TEMPLATES;
}

export function renderEmail<T extends EmailTemplateName>(
  template: T,
  data: EmailTemplateData[T],
): RenderedEmail {
  return TEMPLATES[template](data);
}

export type { RenderedEmail };
