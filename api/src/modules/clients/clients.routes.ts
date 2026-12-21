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

const TAG = 'Clientes';
const SCOPE =
  'Agente vê os clientes dos produtores dele; produtor vê só os próprios. Cliente fora do escopo responde 404.';

export const clientsRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get(
    '/clients',
    {
      schema: {
        tags: [TAG],
        summary: 'Listar clientes',
        description: `Todos os papéis. \`q\` busca por nome, nome fantasia, e-mail ou início do CPF/CNPJ. Ordenação: \`createdAt\` ou \`name\`. ${SCOPE}`,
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
        summary: 'Cadastrar cliente',
        description:
          'CPF para pessoa física, CNPJ (numérico ou alfanumérico) para jurídica, únicos na corretora (409). `birthDate` só vale para PF; `tradeName` e `stateRegistration` só para PJ (os do outro tipo são gravados vazios). Produtor responsável: o produtor logado é sempre o responsável; o agente deve escolher um dos seus produtores (422); os demais papéis escolhem um produtor ativo, se quiserem.',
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
        summary: 'Detalhar cliente',
        description: `Com contadores de vínculos e o resumo de IA (quando existir). ${SCOPE}`,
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
        summary: 'Editar cliente',
        description:
          '`type` e `document` não mudam. `status: INACTIVE` impede novas propostas e negociações. Troca de produtor segue as regras do cadastro (422).',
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
        summary: 'Excluir cliente',
        description:
          'Owner, admin e manager. Só sem itens cobertos, propostas, apólices, sinistros, negociações e anexos (409: inative em vez de excluir).',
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
