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

const TAG = 'Ramos e coberturas';

export const coveragesRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get(
    '/coverages',
    {
      schema: {
        tags: [TAG],
        summary: 'Listar coberturas',
        description:
          'Todos os papéis. Filtre pelo ramo com `lineId`; `q` busca por nome ou código. Ordenação: `name` (padrão), `code` ou `createdAt`.',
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
        summary: 'Cadastrar cobertura',
        description:
          'Owner, admin e manager. Código único dentro do ramo (409). Ramo inexistente → 422. O ramo tem uma única cobertura básica ativa (`isBasic`), obrigatória em todo item de proposta do ramo; marcar uma segunda → 422.',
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
        summary: 'Detalhar cobertura',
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
        summary: 'Editar cobertura',
        description:
          'Owner, admin e manager. O ramo não muda. Mesmas regras de código e de cobertura básica do cadastro.',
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
        summary: 'Excluir cobertura',
        description:
          'Owner, admin e manager. Só se nenhum item de proposta ou apólice a contratou (409: inative em vez de excluir).',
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
