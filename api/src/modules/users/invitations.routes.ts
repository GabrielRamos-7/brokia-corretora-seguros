// Convites (PRD, seção 9.3). Só HTTP: valida, chama o serviço e responde.
import {
  acceptExistingResponseSchema,
  acceptInvitationBodySchema,
  createInvitationBodySchema,
  enqueuedResponseSchema,
  invitationPublicResponseSchema,
  invitationResponseSchema,
  messageResponseSchema,
} from '@brokia/shared';
import type { FastifyRequest } from 'fastify';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { UnauthenticatedError } from '../../shared/errors/domain-errors.js';
import { pageResponseSchema } from '../../shared/http/pagination.js';
import { requestMeta } from '../../shared/http/request-meta.js';
import { invitationParamsSchema, listInvitationsQuerySchema } from './users.schemas.js';
import * as service from './invitations.service.js';

const TAG = 'Membros e convites';

const ipKey = (prefix: string) => (request: FastifyRequest) => `${prefix}:${request.ip}`;

export const invitationsRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get(
    '/invitations',
    {
      schema: {
        tags: [TAG],
        summary: 'Convites da corretora ativa',
        description: '`expired` = pendente com validade vencida (pode ser reenviado).',
        querystring: listInvitationsQuerySchema,
        response: { 200: pageResponseSchema(invitationResponseSchema) },
      },
    },
    async (request) => service.list(request.ctx!, request.query),
  );

  app.post(
    '/invitations',
    {
      schema: {
        tags: [TAG],
        summary: 'Convidar alguém para a corretora',
        description:
          'Owner convida qualquer papel exceto owner; admin convida manager, staff, agent e producer. `agent` e `producer` exigem `partnerId`: cadastro de agente ou produtor (do tipo do papel), ativo e sem usuário. Validade de 7 dias.',
        body: createInvitationBodySchema,
        response: { 201: invitationResponseSchema },
      },
    },
    async (request, reply) => {
      const invitation = await service.create(request.ctx!, request.body);
      return reply.status(201).send(invitation);
    },
  );

  app.post(
    '/invitations/:id/resend',
    {
      schema: {
        tags: [TAG],
        summary: 'Reenviar um convite',
        description: 'Renova a validade (7 dias) e enfileira um novo e-mail.',
        params: invitationParamsSchema,
        response: { 202: enqueuedResponseSchema },
      },
    },
    async (request, reply) => {
      const result = await service.resend(request.ctx!, request.params.id);
      return reply.status(202).send(result);
    },
  );

  app.delete(
    '/invitations/:id',
    {
      schema: {
        tags: [TAG],
        summary: 'Cancelar um convite',
        params: invitationParamsSchema,
      },
    },
    async (request, reply) => {
      await service.cancel(request.ctx!, request.params.id);
      return reply.status(204).send();
    },
  );

  app.get(
    '/invitations/:id/public',
    {
      config: {
        public: true,
        rateLimit: { max: 60, timeWindow: '1 hour', keyGenerator: ipKey('invite-view-ip') },
      },
      schema: {
        tags: [TAG],
        summary: 'Dados públicos do convite',
        description: 'Para a página de aceite: e-mail mascarado e se o convidado já tem conta.',
        params: invitationParamsSchema,
        response: { 200: invitationPublicResponseSchema },
      },
    },
    async (request) => service.getPublic(request.params.id),
  );

  app.post(
    '/invitations/:id/accept',
    {
      config: {
        public: true,
        // PRD, seção 13.3: 10 aceites por hora por IP.
        rateLimit: { max: 10, timeWindow: '1 hour', keyGenerator: ipKey('invite-accept-ip') },
      },
      schema: {
        tags: [TAG],
        summary: 'Aceitar convite criando a conta',
        description:
          'Cria o usuário (e-mail já verificado), a associação e os vínculos numa transação. E-mail que já tem conta → 409 (use `accept-existing` depois do login).',
        params: invitationParamsSchema,
        body: acceptInvitationBodySchema,
        response: { 201: messageResponseSchema },
      },
    },
    async (request, reply) => {
      const result = await service.accept(request.params.id, request.body, requestMeta(request));
      return reply.status(201).send(result);
    },
  );

  app.post(
    '/invitations/:id/accept-existing',
    {
      config: {
        access: 'session',
        rateLimit: { max: 10, timeWindow: '1 hour', keyGenerator: ipKey('invite-accept-ip') },
      },
      schema: {
        tags: [TAG],
        summary: 'Aceitar convite com a conta logada',
        description:
          'O e-mail da sessão deve ser o do convite (403). A corretora do convite vira a ativa da sessão.',
        params: invitationParamsSchema,
        response: { 200: acceptExistingResponseSchema },
      },
    },
    async (request) => {
      const session = request.authSession;
      if (!session) throw new UnauthenticatedError();
      return service.acceptExisting(
        {
          userId: session.user.id,
          name: session.user.name,
          email: session.user.email,
          sessionId: session.session.id,
        },
        request.params.id,
        requestMeta(request),
      );
    },
  );
};
