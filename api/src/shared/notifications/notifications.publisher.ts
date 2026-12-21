// Publicação de notificações no Redis (PRD, seção 8.19). Usado pela API e pelo worker, SEMPRE
// depois do commit da transação que gravou a notificação.
import type { NotificationResponse } from '@brokia/shared';
import { createLogger } from '../../core/logger.js';
import { getRedis } from '../redis/redis.js';

export const NOTIFICATIONS_CHANNEL = 'notifications';

export interface NotificationEvent {
  brokerageId: string;
  userId: string;
  notification: NotificationResponse;
}

const log = createLogger('api').child({ component: 'notifications' });

/**
 * Publica cada notificação no canal. Falha de publicação não desfaz nada: a notificação já está
 * no banco e aparece na listagem e no contador; só a entrega em tempo real é perdida.
 */
export async function publishNotifications(events: readonly NotificationEvent[]): Promise<void> {
  for (const event of events) {
    try {
      await getRedis().publish(NOTIFICATIONS_CHANNEL, JSON.stringify(event));
    } catch (error) {
      log.error(
        { err: error, brokerageId: event.brokerageId, notificationId: event.notification.id },
        'falha ao publicar notificação',
      );
    }
  }
}
