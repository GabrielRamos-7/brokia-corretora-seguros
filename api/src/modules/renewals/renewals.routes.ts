// Renovações (PRD, seções 9.9 e 9.12). Só HTTP: valida, chama um serviço e responde. A criação
// manual fica em `/policies/:id/renewal`; a automática é do job `renewals.scan`.
import {
  RENEWAL_SORT_FIELDS,
  proposalResponseSchema,
  renewalLostBodySchema,
  renewalResponseSchema,
  renewalsFilterSchema,
  renewalStartProposalBodySchema,
  renewalUpdateBodySchema,
} from '@brokia/shared';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { errorResponses } from '../../shared/http/error-responses.js';
import {
  pageResponseSchema,
  paginationQuerySchema,
  sortQuerySchema,
} from '../../shared/http/pagination.js';
import { idParamsSchema } from '../../shared/http/params.js';
import * as service from './renewals.service.js';

const TAG = 'Renewals';
const SCOPE =
  'Visible when the previous policy is visible: agents see the policies of their portfolio and producers their own (outside the scope → 404).';

const listQuerySchema = paginationQuerySchema
  .extend(renewalsFilterSchema.shape)
  .extend({ sort: sortQuerySchema(RENEWAL_SORT_FIELDS, 'dueDate:asc') });

export const renewalsRoutes: FastifyPluginAsyncZod = async (app) => {
  app.post(
    '/policies/:id/renewal',
    {
      schema: {
        tags: ['Policies', TAG],
        summary: 'Create the renewal of a policy',
        description:
          'Owner, admin, manager and staff. Manual creation for an ACTIVE or EXPIRED policy without a renewal (otherwise 409), as PENDING with `dueDate` = policy end date. The daily job `renewals.scan` creates the others.',
        params: idParamsSchema,
        response: { 201: renewalResponseSchema, ...errorResponses(409) },
      },
    },
    async (request, reply) => {
      const renewal = await service.createForPolicy(request.ctx!, request.params.id);
      return reply.status(201).send(renewal);
    },
  );

  app.get(
    '/renewals',
    {
      schema: {
        tags: [TAG],
        summary: 'List renewals',
        description: `All roles. Default order: \`dueDate:asc\`. ${SCOPE}`,
        querystring: listQuerySchema,
        response: { 200: pageResponseSchema(renewalResponseSchema) },
      },
    },
    async (request) => service.list(request.ctx!, request.query),
  );

  app.get(
    '/renewals/:id',
    {
      schema: {
        tags: [TAG],
        summary: 'Get a renewal',
        description: `With the previous policy, the renewal proposal and the new policy. ${SCOPE}`,
        params: idParamsSchema,
        response: { 200: renewalResponseSchema },
      },
    },
    async (request) => service.getById(request.ctx!, request.params.id),
  );

  app.patch(
    '/renewals/:id',
    {
      schema: {
        tags: [TAG],
        summary: 'Assign a renewal or update its notes',
        description:
          'Owner, admin, manager and staff. `assignedToUserId` must be a member of the brokerage who can see the policy (agents and producers only within their portfolio; otherwise 422); `null` removes the assignee. A new assignee of an open renewal receives the `renewal-assigned` email (not when assigning to yourself).',
        params: idParamsSchema,
        body: renewalUpdateBodySchema,
        response: { 200: renewalResponseSchema, ...errorResponses(422) },
      },
    },
    async (request) => service.update(request.ctx!, request.params.id, request.body),
  );

  app.post(
    '/renewals/:id/proposal',
    {
      schema: {
        tags: [TAG],
        summary: 'Start the renewal proposal',
        description: `All roles, within their scope. PENDING renewal, or IN_PROGRESS whose previous proposal ended REJECTED/CANCELLED/EXPIRED (that link is undone); otherwise 409. Creates a DRAFT proposal linked to the renewal, copying client, line, agent, producer, the active items and their coverages, premiums and payment terms of the previous policy; insurer = \`insurerId\` or the previous one; the term starts at the previous end date with the same length; percentages come from the current records (insurer commission, falling back to the previous policy). The renewal becomes IN_PROGRESS. Inactive client, insurer or line → 422. ${SCOPE}`,
        params: idParamsSchema,
        body: renewalStartProposalBodySchema,
        response: { 201: proposalResponseSchema, ...errorResponses(409, 422) },
      },
    },
    async (request, reply) => {
      const proposal = await service.startProposal(request.ctx!, request.params.id, request.body);
      return reply.status(201).send(proposal);
    },
  );

  app.post(
    '/renewals/:id/lost',
    {
      schema: {
        tags: [TAG],
        summary: 'Mark a renewal as lost',
        description:
          'Owner, admin, manager and staff. PENDING or IN_PROGRESS → LOST with the `reason` (otherwise 409); an open renewal proposal (DRAFT, SENT, UNDER_ANALYSIS or APPROVED) is cancelled with the same reason.',
        params: idParamsSchema,
        body: renewalLostBodySchema,
        response: { 200: renewalResponseSchema, ...errorResponses(409) },
      },
    },
    async (request) => service.markLost(request.ctx!, request.params.id, request.body),
  );
};
