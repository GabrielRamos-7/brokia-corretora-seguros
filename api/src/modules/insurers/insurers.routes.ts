// Seguradoras (PRD, seção 9.5). Só HTTP: valida, chama um serviço e responde.
import {
  insurerCreateBodySchema,
  insurerResponseSchema,
  insurerUpdateBodySchema,
} from '@brokia/shared';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { errorResponses, noContentResponse } from '../../shared/http/error-responses.js';
import { pageResponseSchema } from '../../shared/http/pagination.js';
import { idParamsSchema } from '../../shared/http/params.js';
import { listInsurersQuerySchema } from './insurers.schemas.js';
import * as service from './insurers.service.js';

const TAG = 'Insurers';

export const insurersRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get(
    '/insurers',
    {
      schema: {
        tags: [TAG],
        summary: 'List insurers',
        description:
          'All roles. `q` searches by name, legal name, SUSEP code or the start of the CNPJ. Sort: `createdAt` or `name`.',
        querystring: listInsurersQuerySchema,
        response: { 200: pageResponseSchema(insurerResponseSchema) },
      },
    },
    async (request) => service.list(request.ctx!, request.query),
  );

  app.post(
    '/insurers',
    {
      schema: {
        tags: [TAG],
        summary: 'Create an insurer',
        description:
          'Owner, admin and manager. Name and CNPJ (optional) unique per brokerage (409). Default commission between 0.01% and 100%.',
        body: insurerCreateBodySchema,
        response: { 201: insurerResponseSchema, ...errorResponses(409) },
      },
    },
    async (request, reply) => {
      const insurer = await service.create(request.ctx!, request.body);
      return reply.status(201).send(insurer);
    },
  );

  app.get(
    '/insurers/:id',
    {
      schema: {
        tags: [TAG],
        summary: 'Get an insurer',
        params: idParamsSchema,
        response: { 200: insurerResponseSchema },
      },
    },
    async (request) => service.getById(request.ctx!, request.params.id),
  );

  app.patch(
    '/insurers/:id',
    {
      schema: {
        tags: [TAG],
        summary: 'Update an insurer',
        description:
          'Owner, admin and manager. An inactive record no longer appears in new-proposal selectors but stays in older records.',
        params: idParamsSchema,
        body: insurerUpdateBodySchema,
        response: { 200: insurerResponseSchema, ...errorResponses(409) },
      },
    },
    async (request) => service.update(request.ctx!, request.params.id, request.body),
  );

  app.delete(
    '/insurers/:id',
    {
      schema: {
        tags: [TAG],
        summary: 'Delete an insurer',
        description:
          'Owner, admin and manager. Only when there are no proposals, policies or deals (409: deactivate instead).',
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
