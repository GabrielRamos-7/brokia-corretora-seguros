// Endossos (PRD, seção 9.10). Só HTTP: valida, chama um serviço e responde. Não existe DELETE:
// endossos terminam em REJECTED ou CANCELLED.
import {
  endorsementCreateBodySchema,
  endorsementIssueBodySchema,
  endorsementResponseSchema,
  endorsementStatusBodySchema,
  endorsementUpdateBodySchema,
  endorsementsFilterSchema,
} from '@brokia/shared';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { errorResponses } from '../../shared/http/error-responses.js';
import { pageResponseSchema, paginationQuerySchema } from '../../shared/http/pagination.js';
import { idParamsSchema } from '../../shared/http/params.js';
import * as service from './endorsements.service.js';

const TAG = 'Endorsements';
const SCOPE =
  'Visible when the policy is visible: agents see the policies of their portfolio and producers their own (outside the scope → 404).';
const CHANGES =
  '`changes` by `type`: CADASTRAL `{ fields: [{ field, from, to }] }` (premiumDelta must be 0) · ITEM_INCLUSION `{ coveredItemId, coverages: [{ coverageId, insuredAmount, deductibleAmount?, premiumAmount? }] }` (item of the policy client, not active in the policy) · ITEM_EXCLUSION `{ policyItemId }` (active item; the policy keeps at least one) · COVERAGE_CHANGE `{ policyItemId, upsert: [...], remove: [coverageId] }` (the item keeps at least one coverage and the basic one) · PREMIUM_ADJUSTMENT `{}` (premiumDelta other than 0).';
const VALUES =
  '`premiumDelta` is the signed net premium: > 0 charges (needs `installmentsCount` 1–12 and `firstDueDate`), < 0 refunds (up to the paid net premium of the policy minus refunds already issued), 0 has no financial effect. `iofDelta` and `totalDelta` are calculated by the API with the line IOF rate.';

export const endorsementsRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get(
    '/endorsements',
    {
      schema: {
        tags: [TAG],
        summary: 'List endorsements',
        description: `All roles, newest first. ${SCOPE}`,
        querystring: paginationQuerySchema.extend(endorsementsFilterSchema.shape),
        response: { 200: pageResponseSchema(endorsementResponseSchema) },
      },
    },
    async (request) => service.list(request.ctx!, request.query),
  );

  app.post(
    '/endorsements',
    {
      schema: {
        tags: [TAG],
        summary: 'Create an endorsement',
        description: `Owner, admin, manager and staff. Created as DRAFT with the next internal number of the policy. Only ACTIVE policies (409); \`effectiveDate\` within the policy term (422). ${VALUES} ${CHANGES}`,
        body: endorsementCreateBodySchema,
        response: { 201: endorsementResponseSchema, ...errorResponses(409, 422) },
      },
    },
    async (request, reply) => {
      const endorsement = await service.create(request.ctx!, request.body);
      return reply.status(201).send(endorsement);
    },
  );

  app.get(
    '/endorsements/:id',
    {
      schema: {
        tags: [TAG],
        summary: 'Get an endorsement',
        description: SCOPE,
        params: idParamsSchema,
        response: { 200: endorsementResponseSchema },
      },
    },
    async (request) => service.getById(request.ctx!, request.params.id),
  );

  app.patch(
    '/endorsements/:id',
    {
      schema: {
        tags: [TAG],
        summary: 'Update a draft endorsement',
        description: `Owner, admin, manager and staff. Only in DRAFT (409). The policy and the type do not change; \`changes\`, when sent, replaces the whole object and is validated for the endorsement type (400). Everything is revalidated (422). ${VALUES}`,
        params: idParamsSchema,
        body: endorsementUpdateBodySchema,
        response: { 200: endorsementResponseSchema, ...errorResponses(409, 422) },
      },
    },
    async (request) => service.update(request.ctx!, request.params.id, request.body),
  );

  app.post(
    '/endorsements/:id/status',
    {
      schema: {
        tags: [TAG],
        summary: 'Change the endorsement status',
        description:
          'Owner, admin, manager and staff. DRAFT → REQUESTED (sent to the insurer; revalidated against the policy); DRAFT/REQUESTED → REJECTED or CANCELLED (`reason`). Issuing has its own route. Other transitions → 409.',
        params: idParamsSchema,
        body: endorsementStatusBodySchema,
        response: { 200: endorsementResponseSchema, ...errorResponses(409, 422) },
      },
    },
    async (request) => service.changeStatus(request.ctx!, request.params.id, request.body),
  );

  app.post(
    '/endorsements/:id/issue',
    {
      schema: {
        tags: [TAG],
        summary: 'Issue an endorsement',
        description:
          'Owner, admin, manager and staff. DRAFT or REQUESTED endorsement of an ACTIVE policy (409); `issueDate` cannot be in the future (422); `insurerEndorsementNumber` is unique per policy (409). Revalidates everything and applies it in one transaction: inclusion creates or reactivates the policy item, exclusion marks it EXCLUDED, coverage change rewrites the item coverages, and an additional charge creates installments that continue the policy sequence ("Endosso N — i/n").',
        params: idParamsSchema,
        body: endorsementIssueBodySchema,
        response: { 200: endorsementResponseSchema, ...errorResponses(409, 422) },
      },
    },
    async (request) => service.issue(request.ctx!, request.params.id, request.body),
  );
};
