// Contratos públicos em @brokia/shared (PRD, seção 9.18).
import { paginationQuerySchema } from '../../shared/http/pagination.js';
import { notificationsFilterSchema } from '@brokia/shared';

export {
  notificationResponseSchema,
  readAllResponseSchema,
  unreadCountResponseSchema,
  type NotificationResponse,
  type NotificationType,
} from '@brokia/shared';

export const listNotificationsQuerySchema = paginationQuerySchema.extend(
  notificationsFilterSchema.shape,
);
