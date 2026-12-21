// Contratos de notificações (PRD, seções 8.19 e 9.18).
import { z } from 'zod';

export const NOTIFICATION_TYPES = [
  'AI_SUMMARY_COMPLETED',
  'AI_SUMMARY_FAILED',
  'REPORT_READY',
  'REPORT_FAILED',
  'RENEWAL_DUE',
  'INSTALLMENT_OVERDUE',
  'COMMISSION_BATCH_DONE',
  'INVITATION_ACCEPTED',
  'SYSTEM',
] as const;
export const notificationTypeSchema = z.enum(NOTIFICATION_TYPES);
export type NotificationType = z.infer<typeof notificationTypeSchema>;

export const notificationResponseSchema = z.object({
  id: z.uuid(),
  type: notificationTypeSchema,
  title: z.string(),
  body: z.string(),
  /** Caminho relativo do frontend (ex.: /settings/members). */
  link: z.string().nullable(),
  readAt: z.iso.datetime().nullable(),
  createdAt: z.iso.datetime(),
});
export type NotificationResponse = z.infer<typeof notificationResponseSchema>;

export const notificationsFilterSchema = z.object({
  unreadOnly: z
    .enum(['true', 'false'])
    .optional()
    .transform((value) => value === 'true'),
});

export const unreadCountResponseSchema = z.object({ count: z.number().int() });
export const readAllResponseSchema = z.object({ updated: z.number().int() });

/** Evento `notification` do stream SSE: o mesmo formato da listagem. */
export const NOTIFICATION_STREAM_EVENT = 'notification';
