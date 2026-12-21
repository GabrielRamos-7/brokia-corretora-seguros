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

const TAG = 'Members and invitations';

export const membersRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get(
    '/members',
    {
      schema: {
        tags: [TAG],
        summary: 'Members of the active brokerage',
        description: 'Owner, admin and manager. `q` searches by name or email.',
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
        summary: 'Change a member role',
        description:
          'Owner changes any member except themselves; admin only changes and assigns manager, staff, agent and producer. `agent` and `producer` require `partnerId` (an agent or producer record matching the role); leaving those roles removes the link.',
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
        summary: 'Transfer ownership',
        description:
          'Owner only: the chosen member becomes owner and the current owner becomes admin.',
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
        summary: 'Remove a member',
        description:
          'The owner cannot be removed (422). Removes the agent/producer link and clears this brokerage from the user active sessions.',
        params: memberParamsSchema,
      },
    },
    async (request, reply) => {
      await service.remove(request.ctx!, request.params.memberId);
      return reply.status(204).send();
    },
  );
};
