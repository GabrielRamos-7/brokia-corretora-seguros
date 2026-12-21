// Ramos (PRD, seção 9.5). Só HTTP: valida, chama um serviço e responde.
import {
  lineCreateBodySchema,
  lineDetailResponseSchema,
  lineResponseSchema,
  lineUpdateBodySchema,
} from '@brokia/shared';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { errorResponses, noContentResponse } from '../../shared/http/error-responses.js';
import { pageResponseSchema } from '../../shared/http/pagination.js';
import { idParamsSchema } from '../../shared/http/params.js';
import { listLinesQuerySchema } from './lines.schemas.js';
import * as service from './lines.service.js';

const TAG = 'Lines and coverages';

export const linesRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get(
    '/lines',
    {
      schema: {
        tags: [TAG],
        summary: 'List lines',
        description:
          'All roles. `q` searches by name or code. Sort: `name` (default), `code` or `createdAt`.',
        querystring: listLinesQuerySchema,
        response: { 200: pageResponseSchema(lineResponseSchema) },
      },
    },
    async (request) => service.list(request.ctx!, request.query),
  );

  app.post(
    '/lines',
    {
      schema: {
        tags: [TAG],
        summary: 'Create a line',
        description:
          'Owner, admin and manager. Code (2 to 10 characters A-Z, 0-9 and _) and name unique per brokerage (409). IOF between 0% and 100%.',
        body: lineCreateBodySchema,
        response: { 201: lineResponseSchema, ...errorResponses(409) },
      },
    },
    async (request, reply) => {
      const line = await service.create(request.ctx!, request.body);
      return reply.status(201).send(line);
    },
  );

  app.get(
    '/lines/:id',
    {
      schema: {
        tags: [TAG],
        summary: 'Get a line',
        description: 'With the line coverage catalog (basic coverage first).',
        params: idParamsSchema,
        response: { 200: lineDetailResponseSchema },
      },
    },
    async (request) => service.getById(request.ctx!, request.params.id),
  );

  app.patch(
    '/lines/:id',
    {
      schema: {
        tags: [TAG],
        summary: 'Update a line',
        description:
          'Owner, admin and manager. An inactive record no longer appears in new-proposal selectors but stays in older records.',
        params: idParamsSchema,
        body: lineUpdateBodySchema,
        response: { 200: lineResponseSchema, ...errorResponses(409) },
      },
    },
    async (request) => service.update(request.ctx!, request.params.id, request.body),
  );

  app.delete(
    '/lines/:id',
    {
      schema: {
        tags: [TAG],
        summary: 'Delete a line',
        description:
          'Owner, admin and manager. Only when there are no proposals, policies or deals (409: deactivate instead). Also removes the line coverage catalog.',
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
