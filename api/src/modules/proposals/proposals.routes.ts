// Propostas (PRD, seção 9.8). Só HTTP: valida, chama um serviço e responde. A geração da apólice
// (`POST /proposals/:id/policy`) fica em policies.routes.ts (PRD, seção 5.3).
import {
  proposalCalculateBodySchema,
  proposalCalculateResponseSchema,
  proposalCreateBodySchema,
  proposalItemCreateBodySchema,
  proposalItemUpdateBodySchema,
  proposalListItemSchema,
  proposalResponseSchema,
  proposalStatusBodySchema,
  proposalUpdateBodySchema,
} from '@brokia/shared';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { errorResponses, noContentResponse } from '../../shared/http/error-responses.js';
import { pageResponseSchema } from '../../shared/http/pagination.js';
import { idParamsSchema, itemParamsSchema } from '../../shared/http/params.js';
import { listProposalsQuerySchema } from './proposals.schemas.js';
import * as service from './proposals.service.js';

const TAG = 'Proposals';
const SCOPE =
  'Agents see proposals where they are the agent or the producer is theirs; producers see their own (outside the scope → 404).';
const DRAFT_ONLY = 'Only in DRAFT (otherwise 409).';

export const proposalsRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get(
    '/proposals',
    {
      schema: {
        tags: [TAG],
        summary: 'List proposals',
        description: `All roles. \`q\` searches the number, the insurer proposal number and the client name or document. ${SCOPE}`,
        querystring: listProposalsQuerySchema,
        response: { 200: pageResponseSchema(proposalListItemSchema) },
      },
    },
    async (request) => service.list(request.ctx!, request.query),
  );

  app.post(
    '/proposals/calculate',
    {
      schema: {
        tags: [TAG],
        summary: 'Calculate IOF, total premium and installments',
        description:
          'All roles. Preview without saving: IOF = round2((net premium + policy fee) × line IOF rate / 100); installments are monthly from `firstDueDate`, with the cents remainder in the 1st one. The web app never calculates on its own.',
        body: proposalCalculateBodySchema,
        response: { 200: proposalCalculateResponseSchema },
      },
    },
    async (request) => service.calculate(request.ctx!, request.body),
  );

  app.post(
    '/proposals',
    {
      schema: {
        tags: [TAG],
        summary: 'Create a proposal',
        description: `All roles. Created as DRAFT with number PRP-YYYY-NNNNNN. IOF and total are calculated by the API. Missing percentages use the insurer commission and the agent/producer shares; a missing \`producerId\` uses the client's producer. Producers always create as themselves; agents only with their own producers. \`items\` is optional. ${SCOPE}`,
        body: proposalCreateBodySchema,
        response: { 201: proposalResponseSchema, ...errorResponses(404, 409, 422) },
      },
    },
    async (request, reply) => {
      const proposal = await service.create(request.ctx!, request.body);
      return reply.status(201).send(proposal);
    },
  );

  app.get(
    '/proposals/:id',
    {
      schema: {
        tags: [TAG],
        summary: 'Get a proposal',
        description: `With items, coverages, AI summary and \`policyId\`. ${SCOPE}`,
        params: idParamsSchema,
        response: { 200: proposalResponseSchema },
      },
    },
    async (request) => service.getById(request.ctx!, request.params.id),
  );

  app.patch(
    '/proposals/:id',
    {
      schema: {
        tags: [TAG],
        summary: 'Update a proposal',
        description: `${DRAFT_ONLY} Client and line only change while the proposal has no items (422). IOF and total are recalculated. ${SCOPE}`,
        params: idParamsSchema,
        body: proposalUpdateBodySchema,
        response: { 200: proposalResponseSchema, ...errorResponses(409, 422) },
      },
    },
    async (request) => service.update(request.ctx!, request.params.id, request.body),
  );

  app.delete(
    '/proposals/:id',
    {
      schema: {
        tags: [TAG],
        summary: 'Delete a draft proposal',
        description: `Soft delete. ${DRAFT_ONLY} Agents and producers only delete the proposals they created (403). A linked renewal goes back to PENDING.`,
        params: idParamsSchema,
        response: { ...noContentResponse, ...errorResponses(409) },
      },
    },
    async (request, reply) => {
      await service.remove(request.ctx!, request.params.id);
      return reply.status(204).send(null);
    },
  );

  app.post(
    '/proposals/:id/items',
    {
      schema: {
        tags: [TAG],
        summary: 'Add an item to a proposal',
        description: `${DRAFT_ONLY} The covered item must be active and belong to the proposal client (422); coverages must be active in the proposal line and include the line basic coverage (422). Repeated item → 409.`,
        params: idParamsSchema,
        body: proposalItemCreateBodySchema,
        response: { 201: proposalResponseSchema, ...errorResponses(409, 422) },
      },
    },
    async (request, reply) => {
      const proposal = await service.addItem(request.ctx!, request.params.id, request.body);
      return reply.status(201).send(proposal);
    },
  );

  app.patch(
    '/proposals/:id/items/:itemId',
    {
      schema: {
        tags: [TAG],
        summary: 'Update the coverages of a proposal item',
        description: `${DRAFT_ONLY} \`coverages\` replaces the whole list.`,
        params: itemParamsSchema,
        body: proposalItemUpdateBodySchema,
        response: { 200: proposalResponseSchema, ...errorResponses(409, 422) },
      },
    },
    async (request) =>
      service.updateItem(request.ctx!, request.params.id, request.params.itemId, request.body),
  );

  app.delete(
    '/proposals/:id/items/:itemId',
    {
      schema: {
        tags: [TAG],
        summary: 'Remove an item from a proposal',
        description: DRAFT_ONLY,
        params: itemParamsSchema,
        response: { ...noContentResponse, ...errorResponses(409) },
      },
    },
    async (request, reply) => {
      await service.removeItem(request.ctx!, request.params.id, request.params.itemId);
      return reply.status(204).send(null);
    },
  );

  app.post(
    '/proposals/:id/status',
    {
      schema: {
        tags: [TAG],
        summary: 'Change the proposal status',
        description:
          'DRAFT → SENT (all roles; revalidates items and coverages, needs at least 1 item); SENT → UNDER_ANALYSIS; SENT/UNDER_ANALYSIS → APPROVED (optional `insurerProposalNumber`) or REJECTED (`reason`); DRAFT/SENT/UNDER_ANALYSIS/APPROVED → CANCELLED (`reason`). Except SENT, only owner, admin, manager and staff. Other transitions → 409. Rejection and cancellation send a linked renewal back to PENDING.',
        params: idParamsSchema,
        body: proposalStatusBodySchema,
        response: { 200: proposalResponseSchema, ...errorResponses(409, 422) },
      },
    },
    async (request) => service.changeStatus(request.ctx!, request.params.id, request.body),
  );

  app.post(
    '/proposals/:id/duplicate',
    {
      schema: {
        tags: [TAG],
        summary: 'Duplicate a proposal',
        description:
          'All roles. New DRAFT with the same data and items, without deal, renewal and insurer numbers; a past validity date is cleared.',
        params: idParamsSchema,
        response: { 201: proposalResponseSchema },
      },
    },
    async (request, reply) => {
      const proposal = await service.duplicate(request.ctx!, request.params.id);
      return reply.status(201).send(proposal);
    },
  );
};
