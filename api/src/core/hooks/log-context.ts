// AsyncLocalStorage SOMENTE para enriquecer logs (requestId, brokerageId, userId).
// NUNCA use este contexto para decidir acesso: a fonte do tenant é request.ctx (PRD, seção 5.4.1).
import { AsyncLocalStorage } from 'node:async_hooks';
import type { FastifyInstance } from 'fastify';

export interface LogContext {
  requestId?: string;
  brokerageId?: string;
  userId?: string;
  jobId?: string;
}

export const logContextStorage = new AsyncLocalStorage<LogContext>();

/** Campos atuais do contexto de log (usado pelo `mixin` do pino). */
export function currentLogContext(): LogContext {
  return logContextStorage.getStore() ?? {};
}

/** Completa o contexto de log da operação atual (ex.: após autenticar o usuário). */
export function setLogContext(values: Partial<LogContext>): void {
  const store = logContextStorage.getStore();
  if (store) Object.assign(store, values);
}

export function registerLogContext(app: FastifyInstance): void {
  // Hook em estilo callback: `done` roda dentro do `run`, então todo o restante do ciclo da
  // requisição (hooks, handler, serialização) enxerga o mesmo store.
  app.addHook('onRequest', (request, _reply, done) => {
    logContextStorage.run({ requestId: request.id }, done);
  });
}
