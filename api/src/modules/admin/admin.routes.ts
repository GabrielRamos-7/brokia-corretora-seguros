// Administração da plataforma (PRD, seção 9.19). Só HTTP: valida, chama o serviço e responde.
// Todas as rotas deste plugin exigem superadmin: o hook `onRoute` força `config.access`, então
// uma rota nova aqui nunca fica aberta para membros de corretora.
import {
  adminAuditLogResponseSchema,
  adminBrokerageDetailSchema,
  adminBrokerageItemSchema,
  adminBrokerageUpdateBodySchema,
  adminEntityItemSchema,
  adminEntityParamsSchema,
  adminMetricsResponseSchema,
  adminUserBanBodySchema,
  adminUserItemSchema,
} from '@brokia/shared';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { idParamsSchema } from '../../shared/http/params.js';
import { pageResponseSchema } from '../../shared/http/pagination.js';
import {
  listAdminAuditLogsQuerySchema,
  listBrokeragesQuerySchema,
  listEntitiesQuerySchema,
  listUsersQuerySchema,
  userParamsSchema,
} from './admin.schemas.js';
import * as service from './admin.service.js';

const TAG = 'Admin';
const SA = 'Superadmin only (`User.role = admin`); no active brokerage required.';

export const adminRoutes: FastifyPluginAsyncZod = async (app) => {
  app.addHook('onRoute', (route) => {
    route.config = { ...route.config, access: 'superadmin' };
  });

  app.get(
    '/admin/metrics',
    {
      schema: {
        tags: [TAG],
        summary: 'Platform metrics',
        description: `${SA} Brokerages by status and plan, users, active policies and job counts per queue (\`queues: null\` when Redis does not answer within 3 s).`,
        response: { 200: adminMetricsResponseSchema },
      },
    },
    async () => service.getMetrics(),
  );

  app.get(
    '/admin/brokerages',
    {
      schema: {
        tags: [TAG],
        summary: 'List brokerages',
        description: `${SA} \`q\` searches trade name, legal name and CNPJ; \`createdFrom\`/\`createdTo\` are dates (YYYY-MM-DD) in America/Sao_Paulo. Sort: \`createdAt\`, \`name\`, \`legalName\`.`,
        querystring: listBrokeragesQuerySchema,
        response: { 200: pageResponseSchema(adminBrokerageItemSchema) },
      },
    },
    async (request) => service.listBrokerages(request.query),
  );

  app.get(
    '/admin/brokerages/:id',
    {
      schema: {
        tags: [TAG],
        summary: 'Brokerage detail',
        description: `${SA} Registration data, owner and counters. Recorded in the audit log as \`admin.read\`.`,
        params: idParamsSchema,
        response: { 200: adminBrokerageDetailSchema },
      },
    },
    async (request) => service.getBrokerage(request.platformCtx!, request.params.id),
  );

  app.patch(
    '/admin/brokerages/:id',
    {
      schema: {
        tags: [TAG],
        summary: 'Suspend/reactivate a brokerage or change its plan',
        description: `${SA} \`SUSPENDED\` blocks every member with \`403 BROKERAGE_SUSPENDED\` on the next request. Each change is audited (\`admin.brokerage.suspend\`, \`admin.brokerage.reactivate\`, \`admin.brokerage.plan_change\`); values equal to the current ones change nothing.`,
        params: idParamsSchema,
        body: adminBrokerageUpdateBodySchema,
        response: { 200: adminBrokerageDetailSchema },
      },
    },
    async (request) =>
      service.updateBrokerage(request.platformCtx!, request.params.id, request.body),
  );

  app.get(
    '/admin/users',
    {
      schema: {
        tags: [TAG],
        summary: 'List users',
        description: `${SA} \`q\` searches name and email; \`role\` is the platform role (\`admin\` = superadmin); \`banned=true\` lists users with a ban in effect.`,
        querystring: listUsersQuerySchema,
        response: { 200: pageResponseSchema(adminUserItemSchema) },
      },
    },
    async (request) => service.listUsers(request.query),
  );

  app.post(
    '/admin/users/:id/ban',
    {
      schema: {
        tags: [TAG],
        summary: 'Ban a user',
        description: `${SA} Blocks sign-in and revokes every session of the user in the same transaction (audit \`admin.user.ban\`). \`expiresAt\` must be in the future (422); without it the ban has no end. Banning yourself → 422.`,
        params: userParamsSchema,
        body: adminUserBanBodySchema,
        response: { 200: adminUserItemSchema },
      },
    },
    async (request) => service.banUser(request.platformCtx!, request.params.id, request.body),
  );

  app.post(
    '/admin/users/:id/unban',
    {
      schema: {
        tags: [TAG],
        summary: 'Unban a user',
        description: `${SA} Idempotent: a user without a ban is returned unchanged (audit \`admin.user.unban\` only when something changes).`,
        params: userParamsSchema,
        response: { 200: adminUserItemSchema },
      },
    },
    async (request) => service.unbanUser(request.platformCtx!, request.params.id),
  );

  app.get(
    '/admin/entities/:entity',
    {
      schema: {
        tags: [TAG],
        summary: 'Read tenant records (read-only)',
        description: `${SA} \`entity\` in the allowlist: clients, proposals, policies, endorsements, claims, renewals, commissions, deals, agents, producers, insurers. \`status\` must be a status of that entity (400); deals use OPEN, WON and LOST. \`from\`/\`to\` filter the creation date. Summary fields only (documents masked, no notes or contact data). Every call is audited as \`admin.read\`.`,
        params: adminEntityParamsSchema,
        querystring: listEntitiesQuerySchema,
        response: { 200: pageResponseSchema(adminEntityItemSchema) },
      },
    },
    async (request) =>
      service.listEntities(request.platformCtx!, request.params.entity, request.query),
  );

  app.get(
    '/admin/audit-logs',
    {
      schema: {
        tags: [TAG],
        summary: 'Global audit log',
        description: `${SA} All brokerages and platform actions (\`brokerage: null\`). \`from\`/\`to\` are dates (YYYY-MM-DD) in America/Sao_Paulo.`,
        querystring: listAdminAuditLogsQuerySchema,
        response: { 200: pageResponseSchema(adminAuditLogResponseSchema) },
      },
    },
    async (request) => service.listAuditLogs(request.query),
  );
};
