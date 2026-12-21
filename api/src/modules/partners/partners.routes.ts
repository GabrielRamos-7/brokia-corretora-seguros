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

const TAG = 'Agentes e produtores';
const SCOPE =
  'Owner, admin, manager e staff veem todos; agente vê a si mesmo e os produtores dele; produtor vê só a si mesmo (fora do escopo → 404).';
const SHARE =
  '`commissionSharePercent` é o percentual da comissão da corretora repassado ao parceiro; agente + produtor não podem passar de 100% (422). Mudar percentuais só vale para propostas criadas depois.';

export const partnersRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get(
    '/partners',
    {
      schema: {
        tags: [TAG],
        summary: 'Listar agentes e produtores',
        description: `Filtre por \`kind\` (AGENT ou PRODUCER). \`q\` busca por nome, e-mail, SUSEP ou início do documento. Ordenação: \`name\` (padrão) ou \`createdAt\`. ${SCOPE}`,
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
        summary: 'Cadastrar agente ou produtor',
        description: `Owner, admin e manager. \`kind\` obrigatório. \`parentId\` (agente ativo) só para produtor; produtor é sempre pessoa física. Documento opcional, CPF ou CNPJ conforme o tipo, único na corretora (409). ${SHARE}`,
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
        summary: 'Detalhar agente ou produtor',
        description: `Agente traz a lista dos seus produtores. ${SCOPE}`,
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
        summary: 'Editar agente ou produtor',
        description: `Owner, admin e manager. \`kind\` não muda. \`userId\` vincula um membro da corretora com o papel correspondente e ainda sem vínculo (422/409); \`null\` desfaz o vínculo. Inativo não pode ser usado em novas propostas e o usuário vinculado perde o acesso à carteira. ${SHARE}`,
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
        summary: 'Excluir agente ou produtor',
        description:
          'Owner, admin e manager. Só sem clientes, propostas, apólices, negociações e repasses; agente com produtores também não pode ser excluído (409).',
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
