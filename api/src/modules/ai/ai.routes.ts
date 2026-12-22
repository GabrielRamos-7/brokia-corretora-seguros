// Resumos com IA (PRD, seção 9.18). Só HTTP: valida, chama o serviço e responde 202. O resumo
// pronto aparece no campo `aiSummary` do detalhe de cada registro e numa notificação.
import { aiSummaryRequestedSchema, type AiSummaryEntity } from '@brokia/shared';
import type { FastifyRequest } from 'fastify';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { rateLimitKey } from '../../core/plugins/security.js';
import { errorResponses } from '../../shared/http/error-responses.js';
import { idParamsSchema } from '../../shared/http/params.js';
import * as service from './ai.service.js';

const TAG = 'AI';

/** PRD, seção 13.3: 10 pedidos de resumo por minuto por usuário. */
const SUMMARY_RATE_LIMIT = {
  max: 10,
  timeWindow: '1 minute',
  keyGenerator: (request: FastifyRequest) => `ai-summary:${rateLimitKey(request)}`,
};

const ROUTES: { path: string; entityType: AiSummaryEntity; label: string }[] = [
  { path: '/clients/:id/ai-summary', entityType: 'CLIENT', label: 'client' },
  { path: '/proposals/:id/ai-summary', entityType: 'PROPOSAL', label: 'proposal' },
  { path: '/policies/:id/ai-summary', entityType: 'POLICY', label: 'policy' },
  { path: '/claims/:id/ai-summary', entityType: 'CLAIM', label: 'claim' },
  { path: '/crm/deals/:id/ai-summary', entityType: 'DEAL', label: 'deal' },
];

export const aiRoutes: FastifyPluginAsyncZod = async (app) => {
  for (const { path, entityType, label } of ROUTES) {
    app.post(
      path,
      {
        config: { rateLimit: SUMMARY_RATE_LIMIT },
        schema: {
          tags: [TAG],
          summary: `Request an AI summary of a ${label}`,
          description: `Needs \`ai:summary\` and read access to the ${label} (outside the portfolio scope → 404). Reserves the summary as PENDING and enqueues \`ai.summary\`; the result shows up in the \`aiSummary\` field of the ${label} detail and in an AI_SUMMARY_COMPLETED (or AI_SUMMARY_FAILED) notification. 409 while another summary of the same record is pending or processing (unless it has been stuck for more than 15 minutes). Limited to 10 requests per minute per user.`,
          params: idParamsSchema,
          response: { 202: aiSummaryRequestedSchema, ...errorResponses(409) },
        },
      },
      async (request, reply) => {
        const result = await service.requestSummary(request.ctx!, entityType, request.params.id);
        return reply.status(202).send(result);
      },
    );
  }
};
