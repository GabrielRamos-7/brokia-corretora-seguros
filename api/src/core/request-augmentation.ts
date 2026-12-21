// Tipos adicionados ao request do Fastify.
import type { PlatformContext, RequestContext } from '../shared/context/request-context.js';
import type { AuthSession } from '../shared/auth/better-auth.js';

/**
 * Acesso exigido por uma rota de /api/v1 (PRD, seção 5.4.2). Padrão: 'tenant'.
 * - 'tenant': sessão + corretora ativa + associação (monta `request.ctx`).
 * - 'session': só sessão válida, sem corretora (ex.: /me, aceite de convite por conta existente).
 * - 'superadmin': sessão com User.role 'admin' (monta `request.platformCtx`).
 */
export type RouteAccess = 'tenant' | 'session' | 'superadmin';

declare module 'fastify' {
  interface FastifyRequest {
    /**
     * Contexto autenticado (usuário + corretora ativa), montado pelo hook de autenticação.
     * Ausente em rotas públicas e em rotas 'session'/'superadmin'.
     */
    ctx?: RequestContext;
    /** Contexto de plataforma, montado em rotas 'superadmin'. */
    platformCtx?: PlatformContext;
    /** Sessão do Better Auth já validada (usuário não banido, sem impersonação). */
    authSession?: AuthSession;
  }
  interface FastifyContextConfig {
    /** false desliga o rate limit na rota (ex.: /health/). */
    rateLimit?: false | Record<string, unknown>;
    /** Rota pública em /api/v1. Precisa ser declarada explicitamente (fechado por padrão). */
    public?: boolean;
    /** Nível de acesso da rota em /api/v1 (padrão 'tenant'). */
    access?: RouteAccess;
  }
}

export {};
