// Sinistros (PRD, seção 9.11). Só HTTP: valida, chama um serviço e responde. Não existe DELETE:
// sinistro nunca é excluído. O resumo com IA (`/claims/:id/ai-summary`) chega na Sprint 19.
import {
  CLAIM_SORT_FIELDS,
  claimCreateBodySchema,
  claimHistoryResponseSchema,
  claimListItemSchema,
  claimNoteBodySchema,
  claimResponseSchema,
  claimsFilterSchema,
  claimStatusBodySchema,
  claimUpdateBodySchema,
} from '@brokia/shared';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { errorResponses } from '../../shared/http/error-responses.js';
import {
  pageResponseSchema,
  paginationQuerySchema,
  sortQuerySchema,
} from '../../shared/http/pagination.js';
import { idParamsSchema } from '../../shared/http/params.js';
import * as service from './claims.service.js';

const TAG = 'Claims';
const SCOPE =
  'Visible when the policy is visible: agents see the policies of their portfolio and producers their own (outside the scope → 404).';

const listQuerySchema = paginationQuerySchema
  .extend(claimsFilterSchema.shape)
  .extend({ sort: sortQuerySchema(CLAIM_SORT_FIELDS) });

export const claimsRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get(
    '/claims',
    {
      schema: {
        tags: [TAG],
        summary: 'List claims',
        description: `All roles. \`q\` searches the claim number, the insurer claim number, the policy number and the client name. ${SCOPE}`,
        querystring: listQuerySchema,
        response: { 200: pageResponseSchema(claimListItemSchema) },
      },
    },
    async (request) => service.list(request.ctx!, request.query),
  );

  app.post(
    '/claims',
    {
      schema: {
        tags: [TAG],
        summary: 'Report a claim',
        description: `All roles, within their scope. Always about a covered item of the policy. Created as REPORTED with number SIN-YYYY-NNNNNN and a history entry. Policy outside the brokerage or the scope → 404. 422 when: the item is not from the policy; the occurrence is outside the policy term; the item was not covered on that date (included later or excluded before); the occurrence is on or after the cancellation date; the occurrence is in the future or \`reportedDate\` (default today) is before the occurrence or in the future. EXPIRED and RENEWED policies accept claims within the term.`,
        body: claimCreateBodySchema,
        response: { 201: claimResponseSchema, ...errorResponses(422) },
      },
    },
    async (request, reply) => {
      const claim = await service.create(request.ctx!, request.body);
      return reply.status(201).send(claim);
    },
  );

  app.get(
    '/claims/:id',
    {
      schema: {
        tags: [TAG],
        summary: 'Get a claim',
        description: `With the item, the history (newest first) and the AI summary. ${SCOPE}`,
        params: idParamsSchema,
        response: { 200: claimResponseSchema },
      },
    },
    async (request) => service.getById(request.ctx!, request.params.id),
  );

  app.patch(
    '/claims/:id',
    {
      schema: {
        tags: [TAG],
        summary: 'Update a claim',
        description:
          'Owner, admin, manager and staff. Description, location, claimed amount and insurer claim number. CLOSED or WITHDRAWN claims → 409.',
        params: idParamsSchema,
        body: claimUpdateBodySchema,
        response: { 200: claimResponseSchema, ...errorResponses(409) },
      },
    },
    async (request) => service.update(request.ctx!, request.params.id, request.body),
  );

  app.post(
    '/claims/:id/status',
    {
      schema: {
        tags: [TAG],
        summary: 'Change the claim status',
        description:
          'Owner, admin, manager and staff. REPORTED → UNDER_ANALYSIS; UNDER_ANALYSIS ↔ PENDING_DOCUMENTS; UNDER_ANALYSIS → APPROVED (`approvedAmount` > 0, optional `deductibleAmount`) or DENIED (`deniedReason`); APPROVED → PAID (`paidAmount` up to the approved amount and `paidDate` between the occurrence and today, otherwise 422); PAID/DENIED → CLOSED; REPORTED/UNDER_ANALYSIS/PENDING_DOCUMENTS → WITHDRAWN (`note` required). Other transitions → 409. Every transition is recorded in the history with the optional `note`.',
        params: idParamsSchema,
        body: claimStatusBodySchema,
        response: { 200: claimResponseSchema, ...errorResponses(409, 422) },
      },
    },
    async (request) => service.changeStatus(request.ctx!, request.params.id, request.body),
  );

  app.post(
    '/claims/:id/notes',
    {
      schema: {
        tags: [TAG],
        summary: 'Add a note to the claim history',
        description: `All roles, in any status. ${SCOPE}`,
        params: idParamsSchema,
        body: claimNoteBodySchema,
        response: { 201: claimHistoryResponseSchema },
      },
    },
    async (request, reply) => {
      const entry = await service.addNote(request.ctx!, request.params.id, request.body);
      return reply.status(201).send(entry);
    },
  );
};
