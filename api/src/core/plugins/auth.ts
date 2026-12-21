// Handler do Better Auth em /api/auth/* (PRD, seção 9.1).
// Fechado por padrão: só os endpoints da allowlist chegam ao Better Auth; o resto responde 404.
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { env } from '../config/env.js';
import { toAppError } from '../error-handler.js';
import { AUTH_BASE_PATH, CLIENT_IP_HEADER, auth } from '../../shared/auth/better-auth.js';
import {
  authErrorBody,
  defaultAuthErrorCode,
  translateAuthError,
  translateAuthSuccessMessage,
} from '../../shared/auth/auth-errors.js';
import {
  ForbiddenError,
  NotFoundError,
  RequestValidationError,
} from '../../shared/errors/domain-errors.js';

type Method = 'GET' | 'POST';

/** Endpoints do Better Auth expostos via HTTP (caminho relativo a /api/auth). */
export const AUTH_ALLOWLIST: ReadonlyArray<{ method: Method; path: string; pattern: RegExp }> = [
  { method: 'POST', path: '/sign-in/email', pattern: /^\/sign-in\/email$/ },
  { method: 'POST', path: '/sign-out', pattern: /^\/sign-out$/ },
  { method: 'GET', path: '/get-session', pattern: /^\/get-session$/ },
  { method: 'POST', path: '/request-password-reset', pattern: /^\/request-password-reset$/ },
  { method: 'GET', path: '/reset-password/{token}', pattern: /^\/reset-password\/[^/]+$/ },
  { method: 'POST', path: '/reset-password', pattern: /^\/reset-password$/ },
  { method: 'GET', path: '/verify-email', pattern: /^\/verify-email$/ },
  { method: 'POST', path: '/send-verification-email', pattern: /^\/send-verification-email$/ },
  { method: 'POST', path: '/change-password', pattern: /^\/change-password$/ },
  { method: 'POST', path: '/organization/set-active', pattern: /^\/organization\/set-active$/ },
  { method: 'GET', path: '/organization/list', pattern: /^\/organization\/list$/ },
];

const IMPERSONATION = /^\/admin\/(impersonate-user|stop-impersonating)$/;

function relativeAuthPath(url: string): string {
  const pathname = url.split('?', 1)[0] ?? '';
  const rest = pathname.slice(AUTH_BASE_PATH.length) || '/';
  return rest.length > 1 && rest.endsWith('/') ? rest.slice(0, -1) : rest;
}

/** Garante que o caminho está liberado; senão lança o erro adequado (PRD, seção 9.1). */
function assertAllowed(method: string, path: string): void {
  if (path === '/sign-up/email') {
    throw new RequestValidationError(
      null,
      'Public sign-up is disabled. Create your account through brokerage registration or an invitation.',
    );
  }
  if (IMPERSONATION.test(path)) throw new ForbiddenError('Impersonation is disabled.');
  const allowed = AUTH_ALLOWLIST.some((e) => e.method === method && e.pattern.test(path));
  if (!allowed) throw new NotFoundError('Route not found.');
}

/** Headers do Node → Headers da Web API, com o IP do cliente definido pela API. */
function toWebHeaders(request: FastifyRequest): Headers {
  const headers = new Headers();
  for (const [key, value] of Object.entries(request.headers)) {
    if (value === undefined) continue;
    const name = key.toLowerCase();
    // Descarta valores enviados pelo cliente para o header interno de IP e headers hop-by-hop.
    if (name === CLIENT_IP_HEADER || name === 'content-length' || name === 'connection') continue;
    if (Array.isArray(value)) for (const v of value) headers.append(key, v);
    else headers.set(key, value);
  }
  headers.set(CLIENT_IP_HEADER, request.ip);
  return headers;
}

function toWebRequest(request: FastifyRequest): Request {
  const url = new URL(request.url, env.BETTER_AUTH_URL);
  const headers = toWebHeaders(request);
  const hasBody = request.method !== 'GET' && request.method !== 'HEAD';
  let body: string | undefined;
  if (hasBody) {
    body = request.body === undefined ? undefined : JSON.stringify(request.body);
    headers.set('content-type', 'application/json');
  }
  return new Request(url, { method: request.method, headers, body });
}

const SKIP_RESPONSE_HEADERS = new Set(['set-cookie', 'content-length', 'transfer-encoding']);

async function sendWebResponse(reply: FastifyReply, response: Response): Promise<void> {
  reply.status(response.status);
  response.headers.forEach((value, key) => {
    if (!SKIP_RESPONSE_HEADERS.has(key.toLowerCase())) reply.header(key, value);
  });
  const cookies = response.headers.getSetCookie();
  if (cookies.length > 0) reply.header('set-cookie', cookies);

  const text = await response.text();

  if (response.status >= 400) {
    let code: string | undefined;
    try {
      const parsed = JSON.parse(text) as { code?: unknown };
      if (typeof parsed.code === 'string') code = parsed.code;
    } catch {
      // Corpo não-JSON (ex.: "Not Found"): usa o código padrão do status.
    }
    const finalCode = code ?? defaultAuthErrorCode(response.status);
    reply.header('content-type', 'application/json; charset=utf-8');
    await reply.send(authErrorBody(finalCode, translateAuthError(response.status, code)));
    return;
  }

  const contentType = response.headers.get('content-type') ?? '';
  if (text.length > 0 && contentType.includes('application/json')) {
    await reply.send(JSON.stringify(sanitizeAuthBody(JSON.parse(text))));
    return;
  }
  await reply.send(text.length > 0 ? text : undefined);
}

/**
 * Ajusta corpos JSON de sucesso: remove o token da sessão (sign-in, get-session), que vive só
 * no cookie httpOnly e não deve ficar acessível ao JavaScript da página, e traduz `message`.
 */
function sanitizeAuthBody(body: unknown): unknown {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return body;
  const rest: Record<string, unknown> = { ...(body as Record<string, unknown>) };
  delete rest.token;
  if (typeof rest.message === 'string') rest.message = translateAuthSuccessMessage(rest.message);
  const session = rest.session;
  if (session && typeof session === 'object' && !Array.isArray(session)) {
    const sessionRest: Record<string, unknown> = { ...(session as Record<string, unknown>) };
    delete sessionRest.token;
    rest.session = sessionRest;
  }
  return rest;
}

async function handleAuth(request: FastifyRequest, reply: FastifyReply): Promise<void> {
  assertAllowed(request.method, relativeAuthPath(request.url));
  const response = await auth.handler(toWebRequest(request));
  await sendWebResponse(reply, response);
}

const ipKey = (request: FastifyRequest) => `auth-ip:${request.ip}`;

export async function registerAuth(app: FastifyInstance): Promise<void> {
  await app.register(async (scope) => {
    // Clientes do Better Auth podem enviar POST com JSON vazio (ex.: sign-out).
    scope.removeContentTypeParser('application/json');
    scope.addContentTypeParser('application/json', { parseAs: 'string' }, (_req, body, done) => {
      const text = typeof body === 'string' ? body : body.toString('utf8');
      if (text.trim() === '') return done(null, undefined);
      try {
        done(null, JSON.parse(text));
      } catch {
        done(new RequestValidationError(null, 'Invalid JSON.'), undefined);
      }
    });

    // Erros desta rota no formato do Better Auth + envelope padrão (ver auth-errors.ts).
    scope.setErrorHandler((error, request, reply) => {
      const appError = toAppError(error);
      if (appError && appError.statusCode < 500) {
        return reply
          .status(appError.statusCode)
          .send(authErrorBody(appError.code, appError.message, appError.details));
      }
      request.log.error({ err: error }, 'erro inesperado em /api/auth');
      return reply
        .status(500)
        .send(authErrorBody('INTERNAL_ERROR', translateAuthError(500, undefined)));
    });

    // Rate limits específicos (PRD, seção 13.3), por IP.
    scope.post(
      `${AUTH_BASE_PATH}/sign-in/email`,
      { config: { rateLimit: { max: 10, timeWindow: '1 minute', keyGenerator: ipKey } } },
      handleAuth,
    );
    for (const path of ['/request-password-reset', '/send-verification-email']) {
      scope.post(
        `${AUTH_BASE_PATH}${path}`,
        { config: { rateLimit: { max: 5, timeWindow: '15 minutes', keyGenerator: ipKey } } },
        handleAuth,
      );
    }

    // Demais caminhos: allowlist dentro do handler (rate limit global).
    scope.route({
      method: ['GET', 'POST'],
      url: `${AUTH_BASE_PATH}/*`,
      // Fora do OpenAPI: as rotas permitidas entram pelo spec do Better Auth (swagger.ts).
      schema: { hide: true },
      handler: handleAuth,
    });
  });
}
