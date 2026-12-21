// Agentes e produtores (PRD, seção 9.6). Só HTTP: valida, chama um serviço e responde.
import {
  partnerCreateBodySchema,
  partnerResponseSchema,
  partnerUpdateBodySchema,
} from '@brokia/shared';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { errorResponses, noContentResponse } from '../../shared/http/error-responses.js';
import { pageResponseSchema } from '../../shared/http/pagination.js';
import { idParamsSchema } from '../../shared/http/params.js';
import { listPartnersQuerySchema } from './partners.schemas.js';
import * as service from './partners.service.js';

const TAG = 'Agents and producers';
const SCOPE =
  'Owner, admin, manager and staff see everyone; an agent sees themselves and their producers; a producer sees only themselves (outside the scope → 404).';
const SHARE =
  '`commissionSharePercent` is the share of the brokerage commission paid to the partner; agent + producer cannot exceed 100% (422). Changing percentages only applies to proposals created afterwards.';

export const partnersRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get(
    '/partners',
    {
      schema: {
        tags: [TAG],
        summary: 'List agents and producers',
        description: `Filter by \`kind\` (AGENT or PRODUCER). \`q\` searches by name, email, SUSEP or the start of the document. Sort: \`name\` (default) or \`createdAt\`. ${SCOPE}`,
        querystring: listPartnersQuerySchema,
        response: { 200: pageResponseSchema(partnerResponseSchema) },
      },
    },
    async (request) => service.list(request.ctx!, request.query),
  );

  app.post(
    '/partners',
    {
      schema: {
        tags: [TAG],
        summary: 'Create an agent or producer',
        description: `Owner, admin and manager. \`kind\` is required. \`parentId\` (active agent) only for producers; a producer is always an individual. Optional document, CPF or CNPJ according to the type, unique per brokerage (409). ${SHARE}`,
        body: partnerCreateBodySchema,
        response: { 201: partnerResponseSchema, ...errorResponses(409, 422) },
      },
    },
    async (request, reply) => {
      const partner = await service.create(request.ctx!, request.body);
      return reply.status(201).send(partner);
    },
  );

  app.get(
    '/partners/:id',
    {
      schema: {
        tags: [TAG],
        summary: 'Get an agent or producer',
        description: `An agent includes the list of their producers. ${SCOPE}`,
        params: idParamsSchema,
        response: { 200: partnerResponseSchema },
      },
    },
    async (request) => service.getById(request.ctx!, request.params.id),
  );

  app.patch(
    '/partners/:id',
    {
      schema: {
        tags: [TAG],
        summary: 'Update an agent or producer',
        description: `Owner, admin and manager. \`kind\` cannot change. \`userId\` links a brokerage member with the matching role and no link yet (422/409); \`null\` removes the link. An inactive partner cannot be used in new proposals and the linked user loses portfolio access. ${SHARE}`,
        params: idParamsSchema,
        body: partnerUpdateBodySchema,
        response: { 200: partnerResponseSchema, ...errorResponses(409, 422) },
      },
    },
    async (request) => service.update(request.ctx!, request.params.id, request.body),
  );

  app.delete(
    '/partners/:id',
    {
      schema: {
        tags: [TAG],
        summary: 'Delete an agent or producer',
        description:
          'Owner, admin and manager. Only when there are no clients, proposals, policies, deals or payouts; an agent with producers cannot be deleted either (409).',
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
