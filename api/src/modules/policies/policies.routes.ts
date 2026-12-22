// Apólices e parcelas (PRD, seções 5.3 e 9.9). Só HTTP: valida, chama um serviço e responde.
// Não existe POST /policies nem DELETE /policies/:id: apólices nascem só da proposta aprovada.
import {
  createPolicyFromProposalBodySchema,
  installmentParamsSchema,
  installmentPayBodySchema,
  installmentResponseSchema,
  installmentRevertBodySchema,
  policyCancelBodySchema,
  policyListItemSchema,
  policyResponseSchema,
  policyUpdateBodySchema,
} from '@brokia/shared';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { errorResponses } from '../../shared/http/error-responses.js';
import { pageResponseSchema } from '../../shared/http/pagination.js';
import { idParamsSchema } from '../../shared/http/params.js';
import * as installmentsService from './installments.service.js';
import { listPoliciesQuerySchema } from './policies.schemas.js';
import * as policiesService from './policies.service.js';

const TAG = 'Policies';
const SCOPE =
  'Agents see policies where they are the agent or the producer is theirs; producers see their own (outside the scope → 404).';

export const policiesRoutes: FastifyPluginAsyncZod = async (app) => {
  app.post(
    '/proposals/:id/policy',
    {
      schema: {
        tags: [TAG],
        summary: 'Generate a policy from the proposal',
        description:
          'Owner, admin, manager and staff. Only APPROVED proposals (otherwise 409). Idempotent: a proposal already CONVERTED returns its policy with 200 (the body is ignored), also under concurrent calls. In one transaction: copies data, frozen percentages, items and coverages; creates the installments; marks the proposal CONVERTED; completes a linked renewal and moves a linked deal to WON. `policyNumber` is unique per brokerage (409); `issueDate` cannot be in the future (422).',
        params: idParamsSchema,
        body: createPolicyFromProposalBodySchema,
        response: {
          200: policyResponseSchema,
          201: policyResponseSchema,
          ...errorResponses(409, 422),
        },
      },
    },
    async (request, reply) => {
      const result = await policiesService.createFromProposal(request.ctx!, {
        proposalId: request.params.id,
        ...request.body,
      });
      return reply.status(result.created ? 201 : 200).send(result.policy);
    },
  );

  app.get(
    '/policies',
    {
      schema: {
        tags: [TAG],
        summary: 'List policies',
        description: `All roles. \`q\` searches the policy number and the client name or document. ${SCOPE}`,
        querystring: listPoliciesQuerySchema,
        response: { 200: pageResponseSchema(policyListItemSchema) },
      },
    },
    async (request) => policiesService.list(request.ctx!, request.query),
  );

  app.get(
    '/policies/:id',
    {
      schema: {
        tags: [TAG],
        summary: 'Get a policy',
        description: `With items, coverages, \`currentNetPremium\` (net premium + issued endorsements), renewal, previous policy and AI summary. ${SCOPE}`,
        params: idParamsSchema,
        response: { 200: policyResponseSchema },
      },
    },
    async (request) => policiesService.getById(request.ctx!, request.params.id),
  );

  app.patch(
    '/policies/:id',
    {
      schema: {
        tags: [TAG],
        summary: 'Update the policy notes',
        description: 'Owner, admin, manager and staff. Only `notes` can change.',
        params: idParamsSchema,
        body: policyUpdateBodySchema,
        response: { 200: policyResponseSchema },
      },
    },
    async (request) => policiesService.update(request.ctx!, request.params.id, request.body),
  );

  app.post(
    '/policies/:id/cancel',
    {
      schema: {
        tags: [TAG],
        summary: 'Cancel a policy',
        description:
          'Owner, admin and manager. Only ACTIVE (409). `cancellationDate` within the term and `refundNetPremium` up to the net premium of the paid installments (422). Cancels pending/overdue installments, draft/requested endorsements, the open renewal and its draft proposal. A refund > 0 generates a REVERSAL commission (−round2(refund × frozen rate)) with negative payouts, competence = cancellation date.',
        params: idParamsSchema,
        body: policyCancelBodySchema,
        response: { 200: policyResponseSchema, ...errorResponses(409, 422) },
      },
    },
    async (request) => policiesService.cancel(request.ctx!, request.params.id, request.body),
  );

  app.get(
    '/policies/:id/installments',
    {
      schema: {
        tags: [TAG],
        summary: 'List the policy installments',
        description: `All roles, ordered by sequence. ${SCOPE}`,
        params: idParamsSchema,
        response: { 200: z.array(installmentResponseSchema) },
      },
    },
    async (request) => installmentsService.list(request.ctx!, request.params.id),
  );

  app.post(
    '/policies/:id/installments/:installmentId/pay',
    {
      schema: {
        tags: [TAG],
        summary: 'Register an installment payment',
        description:
          'Owner, admin, manager and staff. Only PENDING or OVERDUE installments of a policy that is not cancelled (409); `paidAt` cannot be in the future (422). In the same transaction creates the REGULAR commission (round2(net amount × frozen rate)) and its agent/producer payouts; the response carries `commissionId`. Paying twice → 409, never a second commission.',
        params: installmentParamsSchema,
        body: installmentPayBodySchema,
        response: { 200: installmentResponseSchema, ...errorResponses(409, 422) },
      },
    },
    async (request) =>
      installmentsService.pay(
        request.ctx!,
        request.params.id,
        request.params.installmentId,
        request.body,
      ),
  );

  app.post(
    '/policies/:id/installments/:installmentId/revert-payment',
    {
      schema: {
        tags: [TAG],
        summary: 'Revert an installment payment',
        description:
          'Owner, admin, manager and staff. Only PAID installments (409). If the installment commission is already settled → 409; a pending one is cancelled and its splits reversed. The installment goes back to PENDING (due date today or later) or OVERDUE.',
        params: installmentParamsSchema,
        body: installmentRevertBodySchema,
        response: { 200: installmentResponseSchema, ...errorResponses(409) },
      },
    },
    async (request) =>
      installmentsService.revertPayment(
        request.ctx!,
        request.params.id,
        request.params.installmentId,
        request.body,
      ),
  );
};
