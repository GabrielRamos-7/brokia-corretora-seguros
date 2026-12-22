// Comissões e repasses (PRD, seções 8.12 e 9.13). Só HTTP: valida, chama um serviço e responde.
// Não existe rota de criação, edição ou exclusão: comissões nascem no pagamento da parcela, no
// cancelamento da apólice ou no endosso de restituição (C1, C13, C14).
import {
  COMMISSION_SORT_FIELDS,
  SPLIT_SORT_FIELDS,
  commissionResponseSchema,
  commissionSettleBodySchema,
  commissionsFilterSchema,
  commissionsSummaryQuerySchema,
  commissionsSummaryResponseSchema,
  splitPageResponseSchema,
  splitPayBatchBodySchema,
  splitPayBatchResponseSchema,
  splitPayBodySchema,
  splitResponseSchema,
  splitsFilterSchema,
} from '@brokia/shared';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { errorResponses } from '../../shared/http/error-responses.js';
import {
  pageResponseSchema,
  paginationQuerySchema,
  sortQuerySchema,
} from '../../shared/http/pagination.js';
import { idParamsSchema } from '../../shared/http/params.js';
import * as splitsService from './commission-splits.service.js';
import * as service from './commissions.service.js';

const COMMISSIONS = 'Commissions';
const SPLITS = 'Commission splits';
const SPLIT_SCOPE =
  'Owner, admin and manager see every payout; agents and producers only the ones where they are the beneficiary (outside the scope → 404).';

const commissionsQuerySchema = paginationQuerySchema
  .extend(commissionsFilterSchema.shape)
  .extend({ sort: sortQuerySchema(COMMISSION_SORT_FIELDS) });

const splitsQuerySchema = paginationQuerySchema
  .extend(splitsFilterSchema.shape)
  .extend({ sort: sortQuerySchema(SPLIT_SORT_FIELDS) });

export const commissionsRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get(
    '/commissions',
    {
      schema: {
        tags: [COMMISSIONS],
        summary: 'List commissions',
        description:
          'Owner, admin and manager. Filters by the policy (insurer, producer, agent) and by competence date. Each commission comes with its payouts, `splitsAmount` and `retainedAmount` (what the brokerage keeps). Default order: `competenceDate:desc`.',
        querystring: commissionsQuerySchema,
        response: { 200: pageResponseSchema(commissionResponseSchema) },
      },
    },
    async (request) => service.list(request.ctx!, request.query),
  );

  app.get(
    '/commissions/summary',
    {
      schema: {
        tags: [COMMISSIONS],
        summary: 'Commission totals of the period',
        description:
          'Owner, admin and manager. By competence date: `received` (settled REGULAR), `receivable` (pending REGULAR), `reversals` (REVERSAL, negative), `net` (the three added) and `expected` (C15: Σ round2(net amount × rate) of the PENDING/OVERDUE installments due in the period; not stored). Cancelled commissions are left out.',
        querystring: commissionsSummaryQuerySchema,
        response: { 200: commissionsSummaryResponseSchema },
      },
    },
    async (request) => service.summary(request.ctx!, request.query),
  );

  app.get(
    '/commissions/:id',
    {
      schema: {
        tags: [COMMISSIONS],
        summary: 'Get a commission',
        description: 'Owner, admin and manager. With the policy, the source and the payouts.',
        params: idParamsSchema,
        response: { 200: commissionResponseSchema },
      },
    },
    async (request) => service.getById(request.ctx!, request.params.id),
  );

  app.post(
    '/commissions/:id/settle',
    {
      schema: {
        tags: [COMMISSIONS],
        summary: 'Settle a commission',
        description:
          'Owner, admin and manager. PENDING → SETTLED (otherwise 409): a REGULAR commission was received from the insurer, a REVERSAL was debited by it. `settledAt` between the competence date and today (422). Settling a REGULAR commission releases its payouts for payment.',
        params: idParamsSchema,
        body: commissionSettleBodySchema,
        response: { 200: commissionResponseSchema, ...errorResponses(409, 422) },
      },
    },
    async (request) => service.settle(request.ctx!, request.params.id, request.body),
  );

  app.get(
    '/commission-splits',
    {
      schema: {
        tags: [SPLITS],
        summary: 'List payouts',
        description: `\`from\`/\`to\` filter by the competence date of the source commission. \`totals\` cover the whole filter (not only the page): \`paid\`, \`payable\` (pending REGULAR whose commission was settled), \`awaitingInsurer\` (pending REGULAR whose commission is still pending), \`reversalsToDeduct\` (pending REVERSAL, negative) and \`balance\` (payable + reversalsToDeduct). Default order: \`competenceDate:desc\`. ${SPLIT_SCOPE}`,
        querystring: splitsQuerySchema,
        response: { 200: splitPageResponseSchema },
      },
    },
    async (request) => splitsService.list(request.ctx!, request.query),
  );

  // Antes de `/commission-splits/:id` para não ser lida como id.
  app.post(
    '/commission-splits/pay-batch',
    {
      schema: {
        tags: [SPLITS],
        summary: 'Pay payouts in a batch',
        description:
          'Owner, admin and manager. 1 to 200 payouts in one transaction: any missing → 404; all from the same beneficiary (422); all PENDING (409); REGULAR ones need the commission settled (422); the net balance (reversals negative) must be ≥ 0 (422 `The batch balance is negative.`). `paidAt` cannot be in the future.',
        body: splitPayBatchBodySchema,
        response: { 200: splitPayBatchResponseSchema, ...errorResponses(409, 422) },
      },
    },
    async (request) => splitsService.payBatch(request.ctx!, request.body),
  );

  app.get(
    '/commission-splits/:id',
    {
      schema: {
        tags: [SPLITS],
        summary: 'Get a payout',
        description: `With the source commission and its policy. ${SPLIT_SCOPE}`,
        params: idParamsSchema,
        response: { 200: splitResponseSchema },
      },
    },
    async (request) => splitsService.getById(request.ctx!, request.params.id),
  );

  app.post(
    '/commission-splits/:id/pay',
    {
      schema: {
        tags: [SPLITS],
        summary: 'Pay a payout',
        description:
          'Owner, admin and manager. Only PENDING (409). A REGULAR payout needs the source commission settled (422 `The commission has not been received from the insurer yet.`); paying a REVERSAL payout means the amount was deducted from or recovered with the beneficiary. `paidAt` cannot be in the future (422).',
        params: idParamsSchema,
        body: splitPayBodySchema,
        response: { 200: splitResponseSchema, ...errorResponses(409, 422) },
      },
    },
    async (request) => splitsService.pay(request.ctx!, request.params.id, request.body),
  );
};
