// helmet, CORS com curingas e rate limit com store Redis (PRD, seção 13.3).
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { env } from '../config/env.js';
import { getRedis } from '../../shared/redis/redis.js';
import { RateLimitedError } from '../../shared/errors/domain-errors.js';

/** Aceita origens exatas e curingas de um nível ("https://*.brokia.digital"). */
export function buildOriginMatcher(origins: readonly string[]) {
  const exact = new Set(origins.filter((o) => !o.includes('*')));
  const patterns = origins
    .filter((o) => o.includes('*'))
    .map((o) => {
      const escaped = o.replace(/[.+?^${}()|[\]\\]/g, '\\$&');
      return new RegExp(`^${escaped.replace('*', '[a-z0-9-]+')}$`, 'i');
    });
  return (origin: string): boolean => exact.has(origin) || patterns.some((p) => p.test(origin));
}

/** Chave do rate limit: usuário autenticado ou, sem sessão, o IP. */
export function rateLimitKey(request: FastifyRequest): string {
  const userId = request.ctx?.userId ?? request.authSession?.user.id;
  return userId ? `user:${userId}` : `ip:${request.ip}`;
}

export async function registerSecurity(app: FastifyInstance): Promise<void> {
  await app.register(helmet, {
    global: true,
    // A API só devolve JSON; a página do Scalar define a própria CSP (plugins/swagger.ts).
    contentSecurityPolicy: {
      useDefaults: false,
      directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] },
    },
    // A API nunca força https: o TLS termina no Traefik/Cloudflare (HSTS é enviado pelo web).
    strictTransportSecurity: false,
    crossOriginResourcePolicy: { policy: 'same-site' },
  });

  const isAllowedOrigin = buildOriginMatcher(env.CORS_ORIGINS);
  await app.register(cors, {
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    exposedHeaders: ['x-request-id', 'content-disposition'],
    maxAge: 600,
    origin: (origin, callback) => {
      // Sem Origin (curl, chamadas do servidor): não há o que liberar.
      if (!origin) return callback(null, false);
      callback(null, isAllowedOrigin(origin));
    },
  });

  await app.register(rateLimit, {
    global: true,
    max: 300,
    timeWindow: '1 minute',
    // preHandler: roda depois da autenticação, para limitar por usuário quando houver sessão.
    hook: 'preHandler',
    redis: getRedis(),
    nameSpace: 'brokia:rl:',
    keyGenerator: rateLimitKey,
    errorResponseBuilder: () => new RateLimitedError(),
  });
}
