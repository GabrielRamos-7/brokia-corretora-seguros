// Identificador único por requisição: gerado no servidor (UUID) e devolvido em X-Request-Id.
// O valor enviado pelo cliente é ignorado, para que logs não possam ser forjados.
import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';

export const REQUEST_ID_HEADER = 'x-request-id';

export function genReqId(): string {
  return randomUUID();
}

export function registerRequestId(app: FastifyInstance): void {
  app.addHook('onRequest', async (request, reply) => {
    reply.header(REQUEST_ID_HEADER, request.id);
  });
}
