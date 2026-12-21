// Tipos adicionados ao request do Fastify.
import type { RequestContext } from '../shared/context/request-context.js';

declare module 'fastify' {
  interface FastifyRequest {
    /**
     * Contexto autenticado (usuário + corretora ativa), montado pelo hook de autenticação.
     * Ausente em rotas públicas.
     */
    ctx?: RequestContext;
  }
  interface FastifyContextConfig {
    /** false desliga o rate limit na rota (ex.: /health/). */
    rateLimit?: false | Record<string, unknown>;
  }
}

export {};
