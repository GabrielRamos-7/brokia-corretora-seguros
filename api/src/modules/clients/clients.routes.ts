// Clientes (PRD, seção 9.4). Só HTTP: valida, chama um serviço e responde.
import {
  clientCreateBodySchema,
  clientListItemSchema,
  clientResponseSchema,
  clientUpdateBodySchema,
} from '@brokia/shared';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { errorResponses, noContentResponse } from '../../shared/http/error-responses.js';
import { pageResponseSchema } from '../../shared/http/pagination.js';
import { idParamsSchema } from '../../shared/http/params.js';
import { listClientsQuerySchema } from './clients.schemas.js';
import * as service from './clients.service.js';

const TAG = 'Clients';
const SCOPE =
  'Agents see the clients of their producers; producers see only their own. A client outside the scope responds 404.';

export const clientsRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get(
    '/clients',
    {
      schema: {
        tags: [TAG],
        summary: 'List clients',
        description: `All roles. \`q\` searches by name, trade name, email or the start of the CPF/CNPJ. Sort: \`createdAt\` or \`name\`. ${SCOPE}`,
        querystring: listClientsQuerySchema,
        response: { 200: pageResponseSchema(clientListItemSchema) },
      },
    },
    async (request) => service.list(request.ctx!, request.query),
  );

  app.post(
    '/clients',
    {
      schema: {
        tags: [TAG],
        summary: 'Create a client',
        description:
          'CPF for individuals, CNPJ (numeric or alphanumeric) for companies, unique per brokerage (409). `birthDate` only applies to individuals; `tradeName` and `stateRegistration` only to companies (the other type is stored empty). Responsible producer: a signed-in producer is always the responsible one; an agent must choose one of their own producers (422); other roles may choose an active producer.',
        body: clientCreateBodySchema,
        response: { 201: clientResponseSchema, ...errorResponses(409, 422) },
      },
    },
    async (request, reply) => {
      const client = await service.create(request.ctx!, request.body);
      return reply.status(201).send(client);
    },
  );

  app.get(
    '/clients/:id',
    {
      schema: {
        tags: [TAG],
        summary: 'Get a client',
        description: `With link counters and the AI summary (when available). ${SCOPE}`,
        params: idParamsSchema,
        response: { 200: clientResponseSchema },
      },
    },
    async (request) => service.getById(request.ctx!, request.params.id),
  );

  app.patch(
    '/clients/:id',
    {
      schema: {
        tags: [TAG],
        summary: 'Update a client',
        description:
          '`type` and `document` cannot change. `status: INACTIVE` blocks new proposals and deals. Changing the producer follows the registration rules (422).',
        params: idParamsSchema,
        body: clientUpdateBodySchema,
        response: { 200: clientResponseSchema, ...errorResponses(422) },
      },
    },
    async (request) => service.update(request.ctx!, request.params.id, request.body),
  );

  app.delete(
    '/clients/:id',
    {
      schema: {
        tags: [TAG],
        summary: 'Delete a client',
        description:
          'Owner, admin and manager. Only when there are no covered items, proposals, policies, claims, deals or attachments (409: deactivate instead).',
        params: idParamsSchema,
        response: { ...noContentResponse, ...errorResponses(409) },
      },
    },
    async (request, reply) => {
      await service.remove(request.ctx!, request.params.id);
      return reply.status(204).send(null);
    },
  );
};
