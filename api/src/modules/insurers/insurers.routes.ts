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

const TAG = 'Seguradoras';

export const insurersRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get(
    '/insurers',
    {
      schema: {
        tags: [TAG],
        summary: 'Listar seguradoras',
        description:
          'Todos os papéis. `q` busca por nome, razão social, código SUSEP ou início do CNPJ. Ordenação: `createdAt` ou `name`.',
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
        summary: 'Cadastrar seguradora',
        description:
          'Owner, admin e manager. Nome e CNPJ (opcional) únicos na corretora (409). Comissão padrão entre 0,01% e 100%.',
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
        summary: 'Detalhar seguradora',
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
        summary: 'Editar seguradora',
        description:
          'Owner, admin e manager. Inativa deixa de aparecer nos seletores de novas propostas, mas continua nos registros antigos.',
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
        summary: 'Excluir seguradora',
        description:
          'Owner, admin e manager. Só sem propostas, apólices e negociações (409: inative em vez de excluir).',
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
