// Itens cobertos (PRD, seção 9.7). Só HTTP: valida, chama um serviço e responde.
import {
  coveredItemCreateBodySchema,
  coveredItemResponseSchema,
  coveredItemUpdateBodySchema,
} from '@brokia/shared';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { errorResponses, noContentResponse } from '../../shared/http/error-responses.js';
import { pageResponseSchema } from '../../shared/http/pagination.js';
import { idParamsSchema } from '../../shared/http/params.js';
import { listCoveredItemsQuerySchema } from './covered-items.schemas.js';
import * as service from './covered-items.service.js';

const TAG = 'Itens cobertos';
const SCOPE =
  'Agente e produtor só acessam itens dos clientes da própria carteira (fora dela → 404).';
const DETAILS =
  '`details` por tipo: VEHICLE (placa ou chassi), PROPERTY (CEP e número), TRAVEL (destino), LIFE (nome e CPF do segurado), EQUIPMENT, CARGO, LIABILITY e OTHER (descrição); os demais campos são opcionais e têm o formato validado quando vêm. `identifier` (placa/chassi, CEP+número ou CPF) é gerado pela API.';

export const coveredItemsRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get(
    '/covered-items',
    {
      schema: {
        tags: [TAG],
        summary: 'Listar itens cobertos',
        description: `Todos os papéis. Filtros por cliente, tipo e status; \`q\` busca na descrição e no início do identificador (placa, chassi, CEP, CPF). ${SCOPE}`,
        querystring: listCoveredItemsQuerySchema,
        response: { 200: pageResponseSchema(coveredItemResponseSchema) },
      },
    },
    async (request) => service.list(request.ctx!, request.query),
  );

  app.post(
    '/covered-items',
    {
      schema: {
        tags: [TAG],
        summary: 'Cadastrar item coberto',
        description: `Todos os papéis. O cliente precisa estar na carteira de quem cadastra (404). ${DETAILS}`,
        body: coveredItemCreateBodySchema,
        response: { 201: coveredItemResponseSchema, ...errorResponses(404) },
      },
    },
    async (request, reply) => {
      const item = await service.create(request.ctx!, request.body);
      return reply.status(201).send(item);
    },
  );

  app.get(
    '/covered-items/:id',
    {
      schema: {
        tags: [TAG],
        summary: 'Detalhar item coberto',
        description: `Com as propostas e apólices em que o item aparece. ${SCOPE}`,
        params: idParamsSchema,
        response: { 200: coveredItemResponseSchema },
      },
    },
    async (request) => service.getById(request.ctx!, request.params.id),
  );

  app.patch(
    '/covered-items/:id',
    {
      schema: {
        tags: [TAG],
        summary: 'Editar item coberto',
        description: `Cliente e tipo não mudam; \`details\` substitui os detalhes inteiros. A edição aparece em todas as propostas e apólices do item, com histórico na auditoria. ${SCOPE}`,
        params: idParamsSchema,
        body: coveredItemUpdateBodySchema,
        response: { 200: coveredItemResponseSchema },
      },
    },
    async (request) => service.update(request.ctx!, request.params.id, request.body),
  );

  app.delete(
    '/covered-items/:id',
    {
      schema: {
        tags: [TAG],
        summary: 'Excluir item coberto',
        description:
          'Owner, admin, manager e staff. Só se o item não estiver em nenhuma proposta ou apólice (409).',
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
