// Relatórios e exportações (PRD, seções 8.16 e 9.16). Só HTTP: valida, chama o serviço e responde.
// As rotas fixas (`catalog`, `exports`) vêm antes de `/reports/:type` (o Fastify prioriza as fixas).
import {
  REPORT_TYPES,
  reportCatalogResponseSchema,
  reportExportCreateBodySchema,
  reportExportCreatedSchema,
  reportExportResponseSchema,
  reportExportsQuerySchema,
  reportPreviewResponseSchema,
  reportTypeSchema,
} from '@brokia/shared';
import { z } from 'zod';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { env } from '../../core/config/env.js';
import { contentDisposition } from '../../shared/http/content-disposition.js';
import { errorResponses } from '../../shared/http/error-responses.js';
import { pageResponseSchema, paginationQuerySchema } from '../../shared/http/pagination.js';
import { idParamsSchema } from '../../shared/http/params.js';
import * as service from './reports.service.js';

const TAG = 'Reports';
const ROLES =
  'PORTFOLIO, PRODUCTION, RENEWALS and CLAIMS: all roles, within the portfolio scope. COMMISSIONS: owner, admin and manager. SPLITS: owner, admin and manager; agent and producer only their own splits (the beneficiary filters are ignored). Other roles → 403.';

const typeParamsSchema = z.object({
  type: z
    .string()
    .transform((value) => value.toUpperCase())
    .pipe(reportTypeSchema)
    .describe(`One of: ${REPORT_TYPES.join(', ')} (case-insensitive).`),
});

/** Filtros do tipo chegam como texto e são validados pelo serviço com o schema do tipo. */
const previewQuerySchema = paginationQuerySchema.catchall(z.string());

export const reportsRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get(
    '/reports/catalog',
    {
      schema: {
        tags: [TAG],
        summary: 'List the reports available to the role',
        description: `All roles. Each report with its filters (partner filters only for the "all" scope), columns and export formats. ${ROLES}`,
        response: { 200: reportCatalogResponseSchema },
      },
    },
    async (request) => service.catalog(request.ctx!),
  );

  app.post(
    '/reports/exports',
    {
      schema: {
        tags: [TAG],
        summary: 'Request a report export',
        description: `${ROLES} Always generated in the background by the worker: answers 202 with the export id; a REPORT_READY (or REPORT_FAILED) notification arrives when it ends. \`filters\` follow the schema of the type (400 otherwise). PDF up to 5,000 rows and CSV up to 100,000 (422 above). Files expire after ${env.REPORT_EXPORT_TTL_DAYS} days.`,
        body: reportExportCreateBodySchema,
        response: { 202: reportExportCreatedSchema, ...errorResponses(422) },
      },
    },
    async (request, reply) => {
      const created = await service.createExport(request.ctx!, request.body);
      return reply.status(202).send(created);
    },
  );

  app.get(
    '/reports/exports',
    {
      schema: {
        tags: [TAG],
        summary: 'List exports',
        description:
          'All roles: their own exports; owner and admin see every export of the brokerage. Newest first.',
        querystring: paginationQuerySchema.extend(reportExportsQuerySchema.shape),
        response: { 200: pageResponseSchema(reportExportResponseSchema) },
      },
    },
    async (request) => service.listExports(request.ctx!, request.query),
  );

  app.get(
    '/reports/exports/:id',
    {
      schema: {
        tags: [TAG],
        summary: 'Get an export',
        description: 'Who requested it, owner and admin (others → 404).',
        params: idParamsSchema,
        response: { 200: reportExportResponseSchema },
      },
    },
    async (request) => service.getExport(request.ctx!, request.params.id),
  );

  app.get(
    '/reports/exports/:id/download',
    {
      schema: {
        tags: [TAG],
        summary: 'Download an export',
        description:
          'Who requested it, owner and admin (others → 404). Only COMPLETED exports (409 while pending or failed); expired or missing file → 410. Sent as `attachment` with `X-Content-Type-Options: nosniff`, `Cache-Control: private, no-store` and `Content-Security-Policy: sandbox`. Audited.',
        params: idParamsSchema,
        response: { 200: z.any().describe('File content (binary).'), ...errorResponses(409, 410) },
      },
    },
    async (request, reply) => {
      const file = await service.downloadExport(request.ctx!, request.params.id);
      reply
        .header('Content-Type', file.mimeType)
        .header('Content-Disposition', contentDisposition('attachment', file.fileName))
        .header('X-Content-Type-Options', 'nosniff')
        .header('Cache-Control', 'private, no-store')
        .header('Content-Security-Policy', 'sandbox');
      if (file.sizeBytes !== null) reply.header('Content-Length', String(file.sizeBytes));
      return reply.send(file.stream);
    },
  );

  app.get(
    '/reports/:type',
    {
      schema: {
        tags: [TAG],
        summary: 'Preview a report',
        description: `${ROLES} Synchronous and always paginated (\`page\`, \`pageSize\` up to 100); the other query parameters are the filters of the type (see the catalog; 400 when invalid). \`totals\` cover the whole filter, not only the page. \`filters\` echoes the effective filters, with server defaults (PORTFOLIO: \`referenceDate\` = today; PRODUCTION: from the 1st of the month to today).`,
        params: typeParamsSchema,
        querystring: previewQuerySchema,
        response: { 200: reportPreviewResponseSchema },
      },
    },
    async (request) => service.preview(request.ctx!, request.params.type, request.query),
  );
};
