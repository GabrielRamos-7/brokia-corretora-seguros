// GET/PATCH /api/v1/me (PRD, seção 9.3). Só HTTP: valida, chama um serviço e responde.
import { meResponseSchema, updateMeBodySchema, userResponseSchema } from '@brokia/shared';
import type { FastifyRequest } from 'fastify';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { UnauthenticatedError } from '../../shared/errors/domain-errors.js';
import * as service from './users.service.js';

function sessionActor(request: FastifyRequest): service.SessionActor {
  const session = request.authSession;
  if (!session) throw new UnauthenticatedError();
  return {
    userId: session.user.id,
    activeBrokerageId: session.session.activeOrganizationId ?? null,
    requestId: request.id,
    ip: request.ip,
    userAgent: request.headers['user-agent'] ?? null,
  };
}

export const usersRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get(
    '/me',
    {
      config: { access: 'session' },
      schema: {
        tags: ['Users'],
        summary: 'Authenticated user, active brokerage and permissions',
        description:
          'Does not require an active brokerage. `permissions` is only for the UI to hide actions; the API always decides.',
        response: { 200: meResponseSchema },
      },
    },
    async (request) => service.getMe(sessionActor(request)),
  );

  app.patch(
    '/me',
    {
      config: { access: 'session' },
      schema: {
        tags: ['Users'],
        summary: 'Update your own name',
        description: 'Password changes go through Better Auth (`POST /api/auth/change-password`).',
        body: updateMeBodySchema,
        response: { 200: userResponseSchema },
      },
    },
    async (request) => service.updateMe(sessionActor(request), request.body),
  );
};
