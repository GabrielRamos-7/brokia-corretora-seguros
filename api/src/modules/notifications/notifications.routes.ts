// Notificações (PRD, seção 9.18). Só HTTP: valida, chama o serviço e responde.
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { NOTIFICATION_STREAM_EVENT } from '@brokia/shared';
import { UnauthenticatedError } from '../../shared/errors/domain-errors.js';
import { idParamsSchema } from '../../shared/http/params.js';
import { pageResponseSchema } from '../../shared/http/pagination.js';
import { openSse } from '../../shared/http/sse.js';
import { notificationsHub } from '../../shared/notifications/notifications.hub.js';
import { assertCan } from '../../shared/auth/assert-can.js';
import {
  listNotificationsQuerySchema,
  notificationResponseSchema,
  readAllResponseSchema,
  unreadCountResponseSchema,
} from './notifications.schemas.js';
import * as service from './notifications.service.js';

const TAG = 'Notificações';

export const notificationsRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get(
    '/notifications',
    {
      schema: {
        tags: [TAG],
        summary: 'Notificações do usuário na corretora ativa',
        querystring: listNotificationsQuerySchema,
        response: { 200: pageResponseSchema(notificationResponseSchema) },
      },
    },
    async (request) => service.list(request.ctx!, request.query),
  );

  app.get(
    '/notifications/unread-count',
    {
      schema: {
        tags: [TAG],
        summary: 'Quantidade de notificações não lidas',
        response: { 200: unreadCountResponseSchema },
      },
    },
    async (request) => service.unreadCount(request.ctx!),
  );

  app.patch(
    '/notifications/:id/read',
    {
      schema: {
        tags: [TAG],
        summary: 'Marcar uma notificação como lida',
        params: idParamsSchema,
        response: { 200: notificationResponseSchema },
      },
    },
    async (request) => service.markRead(request.ctx!, request.params.id),
  );

  app.post(
    '/notifications/read-all',
    {
      schema: {
        tags: [TAG],
        summary: 'Marcar todas como lidas',
        response: { 200: readAllResponseSchema },
      },
    },
    async (request) => service.markAllRead(request.ctx!),
  );

  app.get(
    '/notifications/stream',
    {
      schema: {
        tags: [TAG],
        summary: 'Stream de notificações (SSE)',
        description:
          '`text/event-stream`. Evento `notification` com o mesmo formato da listagem e comentário `: ping` a cada 20 s. Entrega só as notificações do usuário na corretora ativa no momento da conexão; ao trocar de corretora, reconecte.',
      },
    },
    async (request, reply) => {
      const ctx = request.ctx!;
      assertCan(ctx, 'notification', 'read');
      if (!ctx.userId) throw new UnauthenticatedError();
      // Assina antes de abrir o stream: erro na assinatura ainda vira resposta JSON.
      const stream = { current: undefined as ReturnType<typeof openSse> | undefined };
      const unsubscribe = await notificationsHub.subscribe(
        ctx.brokerageId,
        ctx.userId,
        (notification) => stream.current?.send(NOTIFICATION_STREAM_EVENT, notification),
      );
      stream.current = openSse(request, reply);
      stream.current.onClose(unsubscribe);
    },
  );
};
