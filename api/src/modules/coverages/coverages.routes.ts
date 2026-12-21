// Catálogo de coberturas (PRD, seção 9.5). Só HTTP: valida, chama um serviço e responde.
import {
  coverageCreateBodySchema,
  coverageResponseSchema,
  coverageUpdateBodySchema,
} from '@brokia/shared';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { errorResponses, noContentResponse } from '../../shared/http/error-responses.js';
import { pageResponseSchema } from '../../shared/http/pagination.js';
import { idParamsSchema } from '../../shared/http/params.js';
import { listCoveragesQuerySchema } from './coverages.schemas.js';
import * as service from './coverages.service.js';

const TAG = 'Lines and coverages';

export const coveragesRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get(
    '/coverages',
    {
      schema: {
        tags: [TAG],
        summary: 'List coverages',
        description:
          'All roles. Filter by line with `lineId`; `q` searches by name or code. Sort: `name` (default), `code` or `createdAt`.',
        querystring: listCoveragesQuerySchema,
        response: { 200: pageResponseSchema(coverageResponseSchema) },
      },
    },
    async (request) => service.list(request.ctx!, request.query),
  );

  app.post(
    '/coverages',
    {
      schema: {
        tags: [TAG],
        summary: 'Create a coverage',
        description:
          'Owner, admin and manager. Code unique within the line (409). Unknown line → 422. A line has a single active basic coverage (`isBasic`), required in every proposal item of the line; marking a second one → 422.',
        body: coverageCreateBodySchema,
        response: { 201: coverageResponseSchema, ...errorResponses(409, 422) },
      },
    },
    async (request, reply) => {
      const coverage = await service.create(request.ctx!, request.body);
      return reply.status(201).send(coverage);
    },
  );

  app.get(
    '/coverages/:id',
    {
      schema: {
        tags: [TAG],
        summary: 'Get a coverage',
        params: idParamsSchema,
        response: { 200: coverageResponseSchema },
      },
    },
    async (request) => service.getById(request.ctx!, request.params.id),
  );

  app.patch(
    '/coverages/:id',
    {
      schema: {
        tags: [TAG],
        summary: 'Update a coverage',
        description:
          'Owner, admin and manager. The line cannot change. Same code and basic coverage rules as creation.',
        params: idParamsSchema,
        body: coverageUpdateBodySchema,
        response: { 200: coverageResponseSchema, ...errorResponses(409, 422) },
      },
    },
    async (request) => service.update(request.ctx!, request.params.id, request.body),
  );

  app.delete(
    '/coverages/:id',
    {
      schema: {
        tags: [TAG],
        summary: 'Delete a coverage',
        description:
          'Owner, admin and manager. Only if no proposal or policy item has contracted it (409: deactivate instead).',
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
