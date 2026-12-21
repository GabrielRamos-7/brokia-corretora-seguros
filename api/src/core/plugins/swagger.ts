// OpenAPI gerado dos schemas Zod + Scalar em /api/docs (PRD, seção 5.7).
import swagger from '@fastify/swagger';
import scalar from '@scalar/fastify-api-reference';
import type { FastifyInstance } from 'fastify';
import { jsonSchemaTransform } from 'fastify-type-provider-zod';
import { env } from '../config/env.js';
import { buildOriginMatcher } from './security.js';

export const DOCS_PREFIX = '/api/docs';

// CSP própria da página de documentação (a CSP global da API é `default-src 'none'`).
const DOCS_CSP = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "connect-src 'self'",
  "worker-src 'self' blob:",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join('; ');

export async function registerSwagger(app: FastifyInstance): Promise<void> {
  if (!env.API_DOCS_ENABLED) return;

  await app.register(swagger, {
    openapi: {
      openapi: '3.1.0',
      info: {
        title: 'Brokia API',
        description:
          'API REST do Brokia. Todas as mensagens exibidas ao usuário estão em português.',
        version: '1.0.0',
      },
      servers: [{ url: '/' }],
      tags: [{ name: 'Saúde', description: 'Verificação de disponibilidade' }],
    },
    transform: jsonSchemaTransform,
  });

  const isAllowedOrigin = buildOriginMatcher(env.CORS_ORIGINS);
  app.addHook('onSend', async (request, reply, payload) => {
    if (request.url === DOCS_PREFIX || request.url.startsWith(`${DOCS_PREFIX}/`)) {
      reply.header('content-security-policy', DOCS_CSP);
      // O Scalar responde o openapi.json com Access-Control-Allow-Origin "*"; vale a regra da API.
      if (reply.getHeader('access-control-allow-origin') === '*') {
        const origin = request.headers.origin;
        if (origin && isAllowedOrigin(origin)) {
          reply.header('access-control-allow-origin', origin);
          reply.header('vary', 'Origin');
        } else {
          reply.removeHeader('access-control-allow-origin');
          reply.removeHeader('access-control-allow-credentials');
        }
        reply.removeHeader('access-control-allow-methods');
        reply.removeHeader('access-control-allow-headers');
      }
    }
    return payload;
  });

  // A exigência de sessão em produção (PRD, seção 5.7) entra com o Better Auth, via hooks.onRequest.
  await app.register(scalar, {
    routePrefix: DOCS_PREFIX,
    logLevel: 'warn',
    configuration: {
      title: 'Brokia API',
      withDefaultFonts: false,
      hideClientButton: true,
    },
  });
}
