// Bull Board em /api/admin/queues (PRD, seção 8.21). Exige sessão de superadmin em todos os
// ambientes: sem sessão → 401; sessão sem User.role 'admin' → 403.
import { createBullBoard } from '@bull-board/api';
import { BullMQAdapter } from '@bull-board/api/bullMQAdapter';
import { FastifyAdapter } from '@bull-board/fastify';
import type { FastifyInstance } from 'fastify';
import { replyWithError } from '../error-handler.js';
import { requireSuperadmin } from '../hooks/auth-context.js';
import { getAllQueues } from '../../shared/queues/queues.js';

export const BULL_BOARD_PREFIX = '/api/admin/queues';

// A UI do Bull Board usa scripts e estilos próprios; a CSP global da API é `default-src 'none'`.
const BULL_BOARD_CSP = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self' data:",
  "connect-src 'self'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join('; ');

export async function registerBullBoard(app: FastifyInstance): Promise<void> {
  const serverAdapter = new FastifyAdapter();
  serverAdapter.setBasePath(BULL_BOARD_PREFIX);
  createBullBoard({
    queues: getAllQueues().map((queue) => new BullMQAdapter(queue)),
    serverAdapter,
    options: { uiConfig: { boardTitle: 'Brokia — filas' } },
  });

  await app.register(
    async (scope) => {
      // O Bull Board instala o próprio error handler (que exporia o stack): o hook responde
      // o erro diretamente, no formato padrão da API.
      scope.addHook('onRequest', async (request, reply) => {
        try {
          await requireSuperadmin(request);
        } catch (error) {
          return replyWithError(request, reply, error);
        }
      });
      scope.addHook('onSend', async (_request, reply, payload) => {
        reply.header('content-security-policy', BULL_BOARD_CSP);
        return payload;
      });
      await scope.register(serverAdapter.registerPlugin());
    },
    { prefix: BULL_BOARD_PREFIX },
  );
}
