// buildApp(): cria o Fastify e registra hooks, plugins e rotas, nesta ordem.
import Fastify, { type FastifyInstance } from 'fastify';
import {
  serializerCompiler,
  validatorCompiler,
  type ZodTypeProvider,
} from 'fastify-type-provider-zod';
import { z } from 'zod';
import './request-augmentation.js';
import { env } from './config/env.js';
import { loggerOptions } from './logger.js';
import { registerErrorHandler } from './error-handler.js';
import { registerLogContext } from './hooks/log-context.js';
import { genReqId, registerRequestId } from './hooks/request-id.js';
import { registerAllowedHosts } from './hooks/allowed-hosts.js';
import { registerSecurity } from './plugins/security.js';
import { registerSwagger } from './plugins/swagger.js';
import { registerBullBoard } from './plugins/bull-board.js';
import { registerAuth } from './plugins/auth.js';
import { registerAuthContext } from './hooks/auth-context.js';
import { healthRoutes } from '../modules/health/health.routes.js';
import { usersRoutes } from '../modules/users/users.routes.js';
import { membersRoutes } from '../modules/users/members.routes.js';
import { invitationsRoutes } from '../modules/users/invitations.routes.js';
import { auditLogsRoutes } from '../modules/users/audit-logs.routes.js';
import { brokeragesRoutes } from '../modules/brokerages/brokerages.routes.js';
import { notificationsRoutes } from '../modules/notifications/notifications.routes.js';
import { clientsRoutes } from '../modules/clients/clients.routes.js';
import { insurersRoutes } from '../modules/insurers/insurers.routes.js';
import { linesRoutes } from '../modules/lines/lines.routes.js';
import { coveragesRoutes } from '../modules/coverages/coverages.routes.js';
import { partnersRoutes } from '../modules/partners/partners.routes.js';
import { coveredItemsRoutes } from '../modules/covered-items/covered-items.routes.js';
import { proposalsRoutes } from '../modules/proposals/proposals.routes.js';
import { policiesRoutes } from '../modules/policies/policies.routes.js';
import { attachmentsRoutes } from '../modules/attachments/attachments.routes.js';
import { endorsementsRoutes } from '../modules/endorsements/endorsements.routes.js';
import { claimsRoutes } from '../modules/claims/claims.routes.js';
import { renewalsRoutes } from '../modules/renewals/renewals.routes.js';
import { commissionsRoutes } from '../modules/commissions/commissions.routes.js';
import { crmRoutes } from '../modules/crm/crm.routes.js';
import { dashboardRoutes } from '../modules/dashboard/dashboard.routes.js';
import { reportsRoutes } from '../modules/reports/reports.routes.js';
import { aiRoutes } from '../modules/ai/ai.routes.js';
import { chatRoutes } from '../modules/chat/chat.routes.js';
import { adminRoutes } from '../modules/admin/admin.routes.js';
import { closeAllSseStreams } from '../shared/http/sse.js';
import { notificationsHub } from '../shared/notifications/notifications.hub.js';
import { basePrisma } from '../shared/db/base-prisma.js';
import { closeQueues } from '../shared/queues/queues.js';
import { closeRedisConnections } from '../shared/redis/redis.js';

// Mensagens de validação do Zod em inglês: a API responde em inglês e o web traduz para o usuário.
z.config(z.locales.en());

export const BODY_LIMIT_BYTES = 1024 * 1024; // 1 MB

export async function buildApp(): Promise<FastifyInstance> {
  const app = Fastify({
    logger: loggerOptions,
    genReqId,
    requestIdLogLabel: 'requestId',
    routerOptions: { ignoreTrailingSlash: true },
    trustProxy: env.TRUST_PROXY,
    bodyLimit: BODY_LIMIT_BYTES,
    return503OnClosing: true,
  }).withTypeProvider<ZodTypeProvider>();

  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);

  // Erros primeiro: plugins encapsulados herdam o handler.
  registerErrorHandler(app);

  // Hooks globais de requisição (ordem: contexto de log → requestId → Host).
  registerLogContext(app);
  registerRequestId(app);
  registerAllowedHosts(app);

  await registerSecurity(app);
  await registerSwagger(app);
  await registerBullBoard(app);

  // Rotas fora do prefixo /api/v1.
  await app.register(healthRoutes);
  await registerAuth(app);

  // /api/v1: fechado por padrão (exige sessão + corretora ativa); rotas públicas declaram
  // `config.public: true` e rotas sem tenant declaram `config.access` (PRD, seção 5.4.2).
  await app.register(
    async (v1) => {
      registerAuthContext(v1);
      await v1.register(usersRoutes);
      await v1.register(brokeragesRoutes);
      await v1.register(membersRoutes);
      await v1.register(invitationsRoutes);
      await v1.register(auditLogsRoutes);
      await v1.register(notificationsRoutes);
      await v1.register(clientsRoutes);
      await v1.register(insurersRoutes);
      await v1.register(linesRoutes);
      await v1.register(coveragesRoutes);
      await v1.register(partnersRoutes);
      await v1.register(coveredItemsRoutes);
      await v1.register(proposalsRoutes);
      await v1.register(policiesRoutes);
      await v1.register(attachmentsRoutes);
      await v1.register(endorsementsRoutes);
      await v1.register(claimsRoutes);
      await v1.register(renewalsRoutes);
      await v1.register(commissionsRoutes);
      await v1.register(crmRoutes);
      await v1.register(dashboardRoutes);
      await v1.register(reportsRoutes);
      await v1.register(aiRoutes);
      await v1.register(chatRoutes);
      await v1.register(adminRoutes);
    },
    { prefix: '/api/v1' },
  );

  // Streams SSE não terminam sozinhos: encerra antes do server.close() esperar as conexões.
  app.addHook('preClose', async () => {
    closeAllSseStreams();
  });

  app.addHook('onClose', async () => {
    notificationsHub.reset();
    await closeQueues();
    await Promise.allSettled([basePrisma.$disconnect(), closeRedisConnections()]);
  });

  return app;
}
