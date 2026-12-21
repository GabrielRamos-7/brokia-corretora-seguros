// Log de auditoria da corretora (PRD, seção 9.3). Só HTTP.
import { auditLogResponseSchema } from '@brokia/shared';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { pageResponseSchema } from '../../shared/http/pagination.js';
import { listAuditLogsQuerySchema } from './users.schemas.js';
import * as service from './audit-logs.service.js';

export const auditLogsRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get(
    '/audit-logs',
    {
      schema: {
        tags: ['Audit'],
        summary: 'Audit log of the active brokerage',
        description: 'Owner and admin. `from`/`to` are dates (YYYY-MM-DD) in America/Sao_Paulo.',
        querystring: listAuditLogsQuerySchema,
        response: { 200: pageResponseSchema(auditLogResponseSchema) },
      },
    },
    async (request) => service.list(request.ctx!, request.query),
  );
};
