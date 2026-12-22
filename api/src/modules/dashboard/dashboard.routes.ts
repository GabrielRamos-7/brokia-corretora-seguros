// Dashboard (PRD, seções 8.15 e 9.16). Só HTTP: valida, chama o serviço e responde.
import { dashboardQuerySchema, dashboardResponseSchema } from '@brokia/shared';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { env } from '../../core/config/env.js';
import * as service from './dashboard.service.js';

export const dashboardRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get(
    '/dashboard',
    {
      schema: {
        tags: ['Dashboard'],
        summary: 'Get the dashboard',
        description: `All roles, within the portfolio scope. One payload per \`period\` (30d, 90d, 12m or ytd; default 30d): KPIs, monthly production and claims (last 12 months), active premium by insurer (top 8 + "Outras") and by line, deal funnel (open stages + won in the period), top producers (scopes "all" and agent) and up to 6 deterministic insights. \`financial\` and \`commissionsByMonth\` only for owner, admin and manager (null otherwise). Cached by time only for ${env.DASHBOARD_CACHE_TTL_SECONDS} s per brokerage, scope and period: a change shows up within that time.`,
        querystring: dashboardQuerySchema,
        response: { 200: dashboardResponseSchema },
      },
    },
    async (request) => service.getDashboard(request.ctx!, request.query.period),
  );
};
