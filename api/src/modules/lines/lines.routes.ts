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

const TAG = 'Ramos e coberturas';

export const linesRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get(
    '/lines',
    {
      schema: {
        tags: [TAG],
        summary: 'Listar ramos',
        description:
          'Todos os papéis. `q` busca por nome ou código. Ordenação: `name` (padrão), `code` ou `createdAt`.',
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
        summary: 'Cadastrar ramo',
        description:
          'Owner, admin e manager. Código (2 a 10 caracteres A-Z, 0-9 e _) e nome únicos na corretora (409). IOF entre 0% e 100%.',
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
        summary: 'Detalhar ramo',
        description: 'Com o catálogo de coberturas do ramo (a básica primeiro).',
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
        summary: 'Editar ramo',
        description:
          'Owner, admin e manager. Inativo deixa de aparecer nos seletores de novas propostas, mas continua nos registros antigos.',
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
        summary: 'Excluir ramo',
        description:
          'Owner, admin e manager. Só sem propostas, apólices e negociações (409: inative em vez de excluir). Remove junto o catálogo de coberturas do ramo.',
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
