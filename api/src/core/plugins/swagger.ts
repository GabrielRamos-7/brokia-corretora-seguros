// OpenAPI gerado dos schemas Zod + Scalar em /api/docs (PRD, seção 5.7).
import swagger from '@fastify/swagger';
import scalar from '@scalar/fastify-api-reference';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { jsonSchemaTransform } from 'fastify-type-provider-zod';
import type { OpenAPIV3_1 } from 'openapi-types';
import { env } from '../config/env.js';
import { requireAuth } from '../hooks/auth-context.js';
import { AUTH_BASE_PATH, auth } from '../../shared/auth/better-auth.js';
import { AUTH_ALLOWLIST } from './auth.js';
import { buildOriginMatcher } from './security.js';
import {
  ERROR_DESCRIPTIONS,
  SUCCESS_DESCRIPTIONS,
  errorJsonSchema,
} from '../../shared/http/error-responses.js';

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

type Paths = NonNullable<OpenAPIV3_1.Document['paths']>;
type Schemas = NonNullable<NonNullable<OpenAPIV3_1.Document['components']>['schemas']>;

const AUTH_TAG = 'Autenticação';

/**
 * Schema do Better Auth (plugin openAPI) reduzido à allowlist de core/plugins/auth.ts, com o
 * prefixo /api/auth e a tag "Autenticação".
 */
async function betterAuthOpenApi(): Promise<{ paths: Paths; schemas: Schemas }> {
  const generated = (await auth.api.generateOpenAPISchema()) as unknown as OpenAPIV3_1.Document;
  const paths: Paths = {};
  for (const entry of AUTH_ALLOWLIST) {
    const item = generated.paths?.[entry.path];
    const method = entry.method.toLowerCase() as 'get' | 'post';
    const operation = item?.[method];
    if (!operation) continue;
    // Sem `security` (bearer) do Better Auth: a API usa só o cookie de sessão.
    const rest = { ...operation };
    delete rest.security;
    const fullPath = `${AUTH_BASE_PATH}${entry.path}`;
    paths[fullPath] = { ...paths[fullPath], [method]: { ...rest, tags: [AUTH_TAG] } };
  }
  return { paths, schemas: generated.components?.schemas ?? {} };
}

type JsonSchemaTransformInput = Parameters<typeof jsonSchemaTransform>[0];
type ResponseMap = Record<string, Record<string, unknown>>;

/**
 * Completa as respostas documentadas de cada rota (PRD, seção 5.7): descrições em pt-BR, 204 nas
 * exclusões e os erros comuns de /api/v1 (400 com entrada, 401/403 fora das rotas públicas,
 * 404 com :id e 429). Os erros próprios do recurso vêm da rota (`errorResponses`). Só afeta a
 * documentação: a serialização usa o schema original da rota.
 */
function documentResponses(
  schema: Record<string, unknown>,
  input: JsonSchemaTransformInput,
): Record<string, unknown> {
  const response: ResponseMap = { ...((schema['response'] as ResponseMap | undefined) ?? {}) };
  for (const [code, value] of Object.entries(response)) {
    if (value && typeof value === 'object' && !('description' in value)) {
      const status = Number(code);
      response[code] = {
        ...value,
        description: SUCCESS_DESCRIPTIONS[status] ?? ERROR_DESCRIPTIONS[status] ?? 'Resposta.',
      };
    }
  }

  const methods = [input.route.method].flat().map((m) => String(m).toUpperCase());
  const hasSuccess = Object.keys(response).some((code) => code.startsWith('2'));
  if (methods.includes('DELETE') && !hasSuccess) {
    response['204'] = { type: 'null', description: SUCCESS_DESCRIPTIONS[204] };
  }

  if (input.url.startsWith('/api/v1/')) {
    const isPublic = Boolean((input.route.config as { public?: boolean } | undefined)?.public);
    const add = (code: number) => {
      if (!(String(code) in response)) {
        response[String(code)] = { ...errorJsonSchema, description: ERROR_DESCRIPTIONS[code] };
      }
    };
    if (schema['body'] || schema['querystring'] || schema['params']) add(400);
    if (!isPublic) {
      add(401);
      add(403);
    }
    if (schema['params']) add(404);
    add(429);
  }
  return { ...schema, response };
}

export async function registerSwagger(app: FastifyInstance): Promise<void> {
  if (!env.API_DOCS_ENABLED) return;

  const authDoc = await betterAuthOpenApi();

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
      tags: [
        { name: 'Saúde', description: 'Verificação de disponibilidade' },
        {
          name: AUTH_TAG,
          description:
            'Endpoints do Better Auth (sessão por cookie httpOnly). Cadastro público desabilitado.',
        },
        { name: 'Usuários', description: 'Perfil do usuário autenticado' },
        {
          name: 'Corretora',
          description: 'Planos, cadastro da corretora e dados da corretora ativa',
        },
        { name: 'Membros e convites', description: 'Equipe da corretora, papéis e convites' },
        { name: 'Auditoria', description: 'Log de auditoria da corretora (owner e admin)' },
        {
          name: 'Notificações',
          description: 'Notificações do usuário e stream em tempo real (SSE)',
        },
        { name: 'Clientes', description: 'Clientes PF e PJ, com escopo de carteira' },
        { name: 'Seguradoras', description: 'Seguradoras parceiras e comissão padrão' },
        { name: 'Ramos e coberturas', description: 'Ramos de seguro e o catálogo de coberturas' },
        {
          name: 'Agentes e produtores',
          description: 'Parceiros comerciais, hierarquia e percentuais de repasse',
        },
        {
          name: 'Itens cobertos',
          description: 'Veículos, imóveis, vidas e demais bens dos clientes',
        },
      ],
    },
    transform: (input) => {
      const out = jsonSchemaTransform(input);
      // Rotas sem schema (handler do Better Auth, arquivos da documentação) ficam como estão.
      if (!out.schema) return out;
      return {
        ...out,
        schema: documentResponses(out.schema as Record<string, unknown>, input),
      };
    },
    // Mescla os endpoints do Better Auth no mesmo documento OpenAPI.
    transformObject: (documentObject) => {
      if (!('openapiObject' in documentObject)) return documentObject.swaggerObject;
      const doc = documentObject.openapiObject as OpenAPIV3_1.Document;
      return {
        ...doc,
        paths: { ...doc.paths, ...authDoc.paths },
        components: {
          ...doc.components,
          schemas: { ...authDoc.schemas, ...doc.components?.schemas },
        },
      };
    },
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

  // Em produção a documentação exige sessão válida (PRD, seção 9.1); em desenvolvimento é pública.
  await app.register(scalar, {
    routePrefix: DOCS_PREFIX,
    logLevel: 'warn',
    ...(env.isProduction
      ? {
          hooks: {
            onRequest: async (request: FastifyRequest) => {
              await requireAuth(request);
            },
          },
        }
      : {}),
    configuration: {
      title: 'Brokia API',
      withDefaultFonts: false,
      hideClientButton: true,
    },
  });
}
