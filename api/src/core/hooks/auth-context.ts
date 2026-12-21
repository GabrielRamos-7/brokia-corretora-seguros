// Hook de autenticação e contexto (PRD, seções 5.4.1 e 5.4.2).
// O tenant vem SEMPRE da sessão; brokerageId enviado em body, query ou header é ignorado.
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { fromNodeHeaders } from 'better-auth/node';
import { auth, type AuthSession } from '../../shared/auth/better-auth.js';
import { isUserBanned, resolveUserContext } from '../../shared/context/resolve-user-context.js';
import type { PlatformContext, RequestContext } from '../../shared/context/request-context.js';
import { ForbiddenError, UnauthenticatedError } from '../../shared/errors/domain-errors.js';
import { setLogContext } from './log-context.js';

const userAgentOf = (request: FastifyRequest) => request.headers['user-agent'] ?? null;

/**
 * Sessão válida do Better Auth (lida uma vez por requisição). Sempre consultada no banco
 * (`disableCookieCache`): sign-out, redefinição de senha, banimento e remoção de sessões
 * valem na hora para a API; o cookie cache (até 5 min) só atende o get-session do frontend.
 */
async function loadSession(request: FastifyRequest): Promise<AuthSession> {
  if (request.authSession) return request.authSession;
  const session = await auth.api.getSession({
    headers: fromNodeHeaders(request.headers),
    query: { disableCookieCache: true },
  });
  if (!session) throw new UnauthenticatedError();
  // Impersonação desabilitada (PRD, seção 13.2): sessão impersonada nunca é aceita.
  if (session.session.impersonatedBy) throw new ForbiddenError('Impersonação desabilitada.');
  if (
    isUserBanned({
      banned: session.user.banned ?? null,
      banExpires: session.user.banExpires ?? null,
    })
  ) {
    throw new ForbiddenError('Usuário bloqueado.');
  }
  request.authSession = session;
  setLogContext({ userId: session.user.id });
  return session;
}

/** Sessão válida, sem exigir corretora ativa. */
export async function requireAuth(request: FastifyRequest): Promise<AuthSession> {
  return loadSession(request);
}

/** Sessão + corretora ativa + associação + corretora não suspensa → `request.ctx`. */
export async function requireTenant(request: FastifyRequest): Promise<RequestContext> {
  if (request.ctx) return request.ctx;
  const session = await loadSession(request);
  const ctx = await resolveUserContext({
    userId: session.user.id,
    brokerageId: session.session.activeOrganizationId,
    requestId: request.id,
    ip: request.ip,
    userAgent: userAgentOf(request),
  });
  request.ctx = ctx;
  setLogContext({ brokerageId: ctx.brokerageId, userId: ctx.userId ?? undefined });
  return ctx;
}

/** Sessão de superadmin (User.role 'admin') → `request.platformCtx`. */
export async function requireSuperadmin(request: FastifyRequest): Promise<PlatformContext> {
  if (request.platformCtx) return request.platformCtx;
  const session = await loadSession(request);
  if (session.user.role !== 'admin') throw new ForbiddenError();
  const platformCtx: PlatformContext = {
    requestId: request.id,
    userId: session.user.id,
    isSuperadmin: true,
    ip: request.ip,
    userAgent: userAgentOf(request),
  };
  request.platformCtx = platformCtx;
  return platformCtx;
}

/**
 * Registra o hook padrão de /api/v1: toda rota é fechada (exige tenant) a menos que declare
 * `config.public: true` ou outro `config.access`.
 */
export function registerAuthContext(scope: FastifyInstance): void {
  scope.addHook('onRequest', async (request) => {
    const config = request.routeOptions.config;
    if (config.public === true) return;
    switch (config.access ?? 'tenant') {
      case 'session':
        await requireAuth(request);
        return;
      case 'superadmin':
        await requireSuperadmin(request);
        return;
      default:
        await requireTenant(request);
    }
  });
}
