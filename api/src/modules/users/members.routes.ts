// Membros (PRD, seção 9.3). Só HTTP: valida, chama o serviço e responde.
import {
  memberParamsSchema,
  memberResponseSchema,
  transferOwnershipBodySchema,
  updateMemberBodySchema,
} from '@brokia/shared';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { pageResponseSchema } from '../../shared/http/pagination.js';
import { listMembersQuerySchema } from './users.schemas.js';
import * as service from './members.service.js';

const TAG = 'Membros e convites';

export const membersRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get(
    '/members',
    {
      schema: {
        tags: [TAG],
        summary: 'Membros da corretora ativa',
        description: 'Owner, admin e manager. `q` busca por nome ou e-mail.',
        querystring: listMembersQuerySchema,
        response: { 200: pageResponseSchema(memberResponseSchema) },
      },
    },
    async (request) => service.list(request.ctx!, request.query),
  );

  app.patch(
    '/members/:memberId',
    {
      schema: {
        tags: [TAG],
        summary: 'Alterar o papel de um membro',
        description:
          'Owner altera qualquer membro exceto a si mesmo; admin só altera e atribui manager, staff, agent e producer. `agent` e `producer` exigem `partnerId` (cadastro de agente ou produtor, do tipo do papel); sair desses papéis desfaz o vínculo.',
        params: memberParamsSchema,
        body: updateMemberBodySchema,
        response: { 200: memberResponseSchema },
      },
    },
    async (request) => service.updateRole(request.ctx!, request.params.memberId, request.body),
  );

  app.post(
    '/members/transfer-ownership',
    {
      schema: {
        tags: [TAG],
        summary: 'Transferir a titularidade',
        description: 'Só o owner: o membro escolhido vira owner e o atual vira admin.',
        body: transferOwnershipBodySchema,
        response: { 200: memberResponseSchema },
      },
    },
    async (request) => service.transferOwnership(request.ctx!, request.body),
  );

  app.delete(
    '/members/:memberId',
    {
      schema: {
        tags: [TAG],
        summary: 'Remover um membro',
        description:
          'O owner não pode ser removido (422). Desfaz o vínculo de agente/produtor e tira esta corretora das sessões ativas do usuário.',
        params: memberParamsSchema,
      },
    },
    async (request, reply) => {
      await service.remove(request.ctx!, request.params.memberId);
      return reply.status(204).send();
    },
  );
};
