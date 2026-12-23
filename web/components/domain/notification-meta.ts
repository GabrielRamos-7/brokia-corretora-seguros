// Aparência de cada tipo de notificação (ícone e tom), usada pelo sino e pela central.
import type { NotificationResponse, NotificationType } from '@brokia/shared';
import type { IconName } from '@/components/ui/icons';
import { RESOURCES, type ResourceName } from '@/lib/query-client';

export type NotificationTone = 'emerald' | 'forest' | 'warning' | 'danger';

export const NOTIFICATION_META: Record<
  NotificationType,
  { icon: IconName; tone: NotificationTone }
> = {
  AI_SUMMARY_COMPLETED: { icon: 'solar:magic-stick-3-linear', tone: 'emerald' },
  AI_SUMMARY_FAILED: { icon: 'solar:shield-warning-linear', tone: 'danger' },
  REPORT_READY: { icon: 'solar:document-text-linear', tone: 'emerald' },
  REPORT_FAILED: { icon: 'solar:shield-warning-linear', tone: 'danger' },
  RENEWAL_DUE: { icon: 'lucide:repeat', tone: 'warning' },
  INSTALLMENT_OVERDUE: { icon: 'solar:wallet-money-linear', tone: 'warning' },
  INVITATION_ACCEPTED: { icon: 'solar:users-group-rounded-linear', tone: 'emerald' },
  SYSTEM: { icon: 'solar:bell-linear', tone: 'forest' },
};

export const NOTIFICATION_TONE_CLASSES: Record<NotificationTone, string> = {
  emerald: 'border-emerald-500/20 bg-emerald-50 text-emerald-700',
  forest: 'border-forest-900/5 bg-forest-50 text-forest-700',
  warning: 'border-warning-200 bg-warning-50 text-warning-800',
  danger: 'border-danger-200 bg-danger-50 text-danger-700',
};

/** Tipos que, ao chegar pelo stream, também viram toast (PRD, seção 12.5). */
export const TOAST_TYPES: ReadonlySet<NotificationType> = new Set([
  'REPORT_READY',
  'AI_SUMMARY_COMPLETED',
]);

/**
 * Destino da notificação no app. A API aponta para o registro (`/renewals/:id`,
 * `/policies/:id`); parcela vencida abre direto na aba Parcelas da apólice.
 */
export function notificationHref(notification: NotificationResponse): string | null {
  const { link, type } = notification;
  if (!link) return null;
  if (type === 'INSTALLMENT_OVERDUE' && /^\/policies\/[^/?#]+$/.test(link)) {
    return `${link}?tab=installments`;
  }
  return link;
}

/** Rótulo da ação que leva ao registro. */
export function notificationLinkLabel(type: NotificationType): string {
  if (type === 'RENEWAL_DUE') return 'Abrir renovação';
  if (type === 'INSTALLMENT_OVERDUE') return 'Ver parcelas';
  if (type === 'REPORT_READY') return 'Baixar';
  if (type === 'REPORT_FAILED') return 'Ver exportações';
  if (type === 'AI_SUMMARY_COMPLETED') return 'Ver resumo';
  return 'Abrir';
}

/** Detalhes com resumo com IA, pelo começo do link da notificação. */
const AI_SUMMARY_LINKS: [RegExp, ResourceName][] = [
  [/^\/clients\/([^/?#]+)$/, RESOURCES.clients],
  [/^\/proposals\/([^/?#]+)$/, RESOURCES.proposals],
  [/^\/policies\/([^/?#]+)$/, RESOURCES.policies],
  [/^\/claims\/([^/?#]+)$/, RESOURCES.claims],
  [/^\/crm\/deals\/([^/?#]+)$/, RESOURCES.deals],
];

/**
 * Registro cujo resumo com IA mudou (AI_SUMMARY_COMPLETED/FAILED): recurso e id tirados do link,
 * para revalidar o detalhe aberto.
 */
export function aiSummaryTarget(
  notification: NotificationResponse,
): { resource: ResourceName; id: string } | null {
  if (notification.type !== 'AI_SUMMARY_COMPLETED' && notification.type !== 'AI_SUMMARY_FAILED') {
    return null;
  }
  for (const [pattern, resource] of AI_SUMMARY_LINKS) {
    const match = notification.link?.match(pattern);
    if (match?.[1]) return { resource, id: match[1] };
  }
  return null;
}
