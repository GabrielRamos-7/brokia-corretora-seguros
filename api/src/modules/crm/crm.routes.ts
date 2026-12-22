// CRM (PRD, seções 8.13 e 9.14). Só HTTP: valida, chama um serviço e responde. O resumo com IA
// da negociação (`POST /crm/deals/:id/ai-summary`) chega com o módulo ai.
import {
  DEAL_SORT_FIELDS,
  activityCreateBodySchema,
  activityResponseSchema,
  activityUpdateBodySchema,
  boardQuerySchema,
  boardResponseSchema,
  dealCardSchema,
  dealCreateBodySchema,
  dealListItemSchema,
  dealMoveBodySchema,
  dealResponseSchema,
  dealsFilterSchema,
  dealUpdateBodySchema,
  pipelineResponseSchema,
  stageCreateBodySchema,
  stageDeleteQuerySchema,
  stageReorderBodySchema,
  stageResponseSchema,
  stageUpdateBodySchema,
} from '@brokia/shared';
import { z } from 'zod';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { errorResponses, noContentResponse } from '../../shared/http/error-responses.js';
import {
  pageResponseSchema,
  paginationQuerySchema,
  sortQuerySchema,
} from '../../shared/http/pagination.js';
import { idParamsSchema } from '../../shared/http/params.js';
import * as service from './crm.service.js';

const TAG = 'CRM';
const SCOPE =
  'Agents see the deals of their portfolio (their own or of their producers) and producers their own or the ones they are responsible for (outside the scope → 404).';

const dealsQuerySchema = paginationQuerySchema
  .extend(dealsFilterSchema.shape)
  .extend({ sort: sortQuerySchema(DEAL_SORT_FIELDS, 'createdAt:desc') });

export const crmRoutes: FastifyPluginAsyncZod = async (app) => {
  // ---------- Funil e etapas ----------

  app.get(
    '/crm/pipeline',
    {
      schema: {
        tags: [TAG],
        summary: 'Get the pipeline',
        description:
          'All roles. The stages of the brokerage pipeline (one per brokerage) in order, with the number of visible deals in each.',
        response: { 200: pipelineResponseSchema },
      },
    },
    async (request) => service.getPipeline(request.ctx!),
  );

  app.post(
    '/crm/stages',
    {
      schema: {
        tags: [TAG],
        summary: 'Create a stage',
        description:
          'Owner, admin and manager. Always OPEN, placed right after the last open stage. Unique name (case-insensitive, 409); at most 12 stages (422); `color` from the design system allowlist (otherwise 400).',
        body: stageCreateBodySchema,
        response: { 201: stageResponseSchema, ...errorResponses(409, 422) },
      },
    },
    async (request, reply) => {
      const stage = await service.createStage(request.ctx!, request.body);
      return reply.status(201).send(stage);
    },
  );

  app.patch(
    '/crm/stages/reorder',
    {
      schema: {
        tags: [TAG],
        summary: 'Reorder the stages',
        description:
          'Owner, admin and manager. `stageIds` must list ALL the stages in the new order (otherwise 422); positions become 0..n−1 in one transaction.',
        body: stageReorderBodySchema,
        response: { 200: z.array(stageResponseSchema), ...errorResponses(422) },
      },
    },
    async (request) => service.reorderStages(request.ctx!, request.body.stageIds),
  );

  app.patch(
    '/crm/stages/:id',
    {
      schema: {
        tags: [TAG],
        summary: 'Rename a stage or change its color',
        description:
          'Owner, admin and manager. The kind (OPEN, WON, LOST) never changes. Name taken → 409.',
        params: idParamsSchema,
        body: stageUpdateBodySchema,
        response: { 200: stageResponseSchema, ...errorResponses(409) },
      },
    },
    async (request) => service.updateStage(request.ctx!, request.params.id, request.body),
  );

  app.delete(
    '/crm/stages/:id',
    {
      schema: {
        tags: [TAG],
        summary: 'Delete a stage',
        description:
          'Owner, admin and manager. WON and LOST stages and the last OPEN stage cannot be deleted (422). A stage with deals requires `targetStageId` (otherwise 409 with `details.dealsCount`), another OPEN stage (otherwise 422): in one transaction the deals go to the end of the target, keeping their order, and the stage is deleted.',
        params: idParamsSchema,
        querystring: stageDeleteQuerySchema,
        response: { ...noContentResponse, ...errorResponses(409, 422) },
      },
    },
    async (request, reply) => {
      await service.deleteStage(request.ctx!, request.params.id, request.query.targetStageId);
      return reply.status(204).send(null);
    },
  );

  // ---------- Negociações ----------

  app.get(
    '/crm/deals',
    {
      schema: {
        tags: [TAG],
        summary: 'List deals',
        description: `All roles. Grid view; \`status\` filters by the stage kind. ${SCOPE}`,
        querystring: dealsQuerySchema,
        response: { 200: pageResponseSchema(dealListItemSchema) },
      },
    },
    async (request) => service.listDeals(request.ctx!, request.query),
  );

  app.get(
    '/crm/board',
    {
      schema: {
        tags: [TAG],
        summary: 'Get the Kanban board',
        description: `All roles. One column per stage, with the first \`limitPerStage\` cards (default 50, max 200) in board order, the filtered total and the sum of the expected premium. ${SCOPE}`,
        querystring: boardQuerySchema,
        response: { 200: boardResponseSchema },
      },
    },
    async (request) => service.getBoard(request.ctx!, request.query),
  );

  app.post(
    '/crm/deals',
    {
      schema: {
        tags: [TAG],
        summary: 'Create a deal',
        description:
          'All roles. `clientId` or `leadName` is required. Default stage: the first OPEN; the card goes to the end of the column. Producers: `producerId` is forced to their own; agents: their own record or one of their producers. `ownerUserId` defaults to the current user and must be a member who can see the deal (422).',
        body: dealCreateBodySchema,
        response: { 201: dealResponseSchema, ...errorResponses(422) },
      },
    },
    async (request, reply) => {
      const deal = await service.createDeal(request.ctx!, request.body);
      return reply.status(201).send(deal);
    },
  );

  app.get(
    '/crm/deals/:id',
    {
      schema: {
        tags: [TAG],
        summary: 'Get a deal',
        description: `All roles. With the 5 most recent activities, the linked proposal and the AI summary. ${SCOPE}`,
        params: idParamsSchema,
        response: { 200: dealResponseSchema },
      },
    },
    async (request) => service.getDeal(request.ctx!, request.params.id),
  );

  app.patch(
    '/crm/deals/:id',
    {
      schema: {
        tags: [TAG],
        summary: 'Update a deal',
        description: `All roles. Without \`stageId\` and \`position\` (use the move route). The client of a deal with a proposal cannot change (409). ${SCOPE}`,
        params: idParamsSchema,
        body: dealUpdateBodySchema,
        response: { 200: dealResponseSchema, ...errorResponses(409, 422) },
      },
    },
    async (request) => service.updateDeal(request.ctx!, request.params.id, request.body),
  );

  app.patch(
    '/crm/deals/:id/move',
    {
      schema: {
        tags: [TAG],
        summary: 'Move or reorder a deal',
        description: `All roles. \`previousDealId\` is the card right above the new place (\`null\` = top). The server computes \`position\`: top → first − 1024; end → last + 1024; between two → integer average; without a gap the column is renumbered (i × 1024) in the same transaction. The status follows the stage: WON sets \`wonAt\`; LOST sets \`lostAt\` and the optional \`lostReason\`; OPEN clears them. ${SCOPE}`,
        params: idParamsSchema,
        body: dealMoveBodySchema,
        response: { 200: dealCardSchema, ...errorResponses(422) },
      },
    },
    async (request) => service.moveDeal(request.ctx!, request.params.id, request.body),
  );

  app.delete(
    '/crm/deals/:id',
    {
      schema: {
        tags: [TAG],
        summary: 'Delete a deal',
        description:
          'Owner, admin and manager. Physical deletion with its activities, audited. A deal with a linked proposal → 409.',
        params: idParamsSchema,
        response: { ...noContentResponse, ...errorResponses(409) },
      },
    },
    async (request, reply) => {
      await service.deleteDeal(request.ctx!, request.params.id);
      return reply.status(204).send(null);
    },
  );

  // ---------- Atividades ----------

  app.get(
    '/crm/deals/:id/activities',
    {
      schema: {
        tags: [TAG],
        summary: 'List the activities of a deal',
        description: `All roles. Newest first. ${SCOPE}`,
        params: idParamsSchema,
        querystring: paginationQuerySchema,
        response: { 200: pageResponseSchema(activityResponseSchema) },
      },
    },
    async (request) => service.listActivities(request.ctx!, request.params.id, request.query),
  );

  app.post(
    '/crm/deals/:id/activities',
    {
      schema: {
        tags: [TAG],
        summary: 'Add an activity',
        description: `All roles. Note, call, email, meeting or task (\`dueAt\` optional). ${SCOPE}`,
        params: idParamsSchema,
        body: activityCreateBodySchema,
        response: { 201: activityResponseSchema },
      },
    },
    async (request, reply) => {
      const activity = await service.createActivity(request.ctx!, request.params.id, request.body);
      return reply.status(201).send(activity);
    },
  );

  app.patch(
    '/crm/activities/:id',
    {
      schema: {
        tags: [TAG],
        summary: 'Edit or complete an activity',
        description:
          'Only the author, or owner, admin, manager and staff (otherwise 403). `completed: true` sets `completedAt`; `false` reopens. The deal must be visible (otherwise 404).',
        params: idParamsSchema,
        body: activityUpdateBodySchema,
        response: { 200: activityResponseSchema },
      },
    },
    async (request) => service.updateActivity(request.ctx!, request.params.id, request.body),
  );
};
