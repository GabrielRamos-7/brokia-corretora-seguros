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
        tags: ['Auditoria'],
        summary: 'Log de auditoria da corretora ativa',
        description: 'Owner e admin. `from`/`to` são datas (AAAA-MM-DD) em America/Sao_Paulo.',
        querystring: listAuditLogsQuerySchema,
        response: { 200: pageResponseSchema(auditLogResponseSchema) },
      },
    },
    async (request) => service.list(request.ctx!, request.query),
  );
};
