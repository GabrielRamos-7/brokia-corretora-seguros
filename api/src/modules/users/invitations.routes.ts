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

const TAG = 'Members and invitations';

const ipKey = (prefix: string) => (request: FastifyRequest) => `${prefix}:${request.ip}`;

export const invitationsRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get(
    '/invitations',
    {
      schema: {
        tags: [TAG],
        summary: 'Invitations of the active brokerage',
        description: '`expired` = pending with an expired validity (can be resent).',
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
        summary: 'Invite someone to the brokerage',
        description:
          'Owner invites any role except owner; admin invites manager, staff, agent and producer. `agent` and `producer` require `partnerId`: an agent or producer record (matching the role), active and without a user. Valid for 7 days.',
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
        summary: 'Resend an invitation',
        description: 'Renews the validity (7 days) and queues a new email.',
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
        summary: 'Cancel an invitation',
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
        summary: 'Public invitation data',
        description:
          'For the accept page: masked email and whether the invitee already has an account.',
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
        summary: 'Accept an invitation by creating the account',
        description:
          'Creates the user (email already verified), the membership and the links in a transaction. An email that already has an account → 409 (use `accept-existing` after signing in).',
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
        summary: 'Accept an invitation with the signed-in account',
        description:
          'The session email must match the invitation (403). The invitation brokerage becomes the active one of the session.',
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
