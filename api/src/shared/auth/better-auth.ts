// Configuração do Better Auth (PRD, seções 5.4, 8.2 e 13.2).
// Única peça que usa basePrisma para sessão, conta e verificação: o adapter não tem tenant.
import { createHash, randomUUID } from 'node:crypto';
import { betterAuth } from 'better-auth';
import { prismaAdapter } from 'better-auth/adapters/prisma';
import { admin } from 'better-auth/plugins/admin';
import { openAPI } from 'better-auth/plugins/open-api';
import { organization } from 'better-auth/plugins/organization';
import { ac, roles } from '@brokia/shared';
import { env } from '../../core/config/env.js';
import { createLogger } from '../../core/logger.js';
import { basePrisma } from '../db/base-prisma.js';
import { audit } from '../audit/audit.service.js';
import { enqueueEmail } from '../email/email.service.js';
import { enqueueInvitationEmail } from '../email/invitation-email.js';

const log = createLogger('api').child({ component: 'better-auth' });

function summarizeLogArg(arg: unknown): string {
  if (arg instanceof Error) {
    const firstLine = arg.message.split('\n').find((line) => line.trim() !== '') ?? '';
    return `${arg.name}: ${firstLine.trim()}`.slice(0, 300);
  }
  if (typeof arg === 'string') return (arg.split('\n', 1)[0] ?? '').slice(0, 300);
  return typeof arg;
}

/** Prefixo dos endpoints do Better Auth na API. */
export const AUTH_BASE_PATH = '/api/auth';

/**
 * Header com o IP do cliente, sempre sobrescrito pela API a partir de `request.ip` (que já
 * respeita TRUST_PROXY). Qualquer valor enviado pelo cliente é descartado.
 */
export const CLIENT_IP_HEADER = 'x-brokia-client-ip';

const SEVEN_DAYS = 60 * 60 * 24 * 7;
const ONE_DAY = 60 * 60 * 24;
const ONE_HOUR = 60 * 60;

/** Parte do token usada nas chaves de idempotência (o token em si nunca é gravado). */
const tokenFingerprint = (token: string) =>
  createHash('sha256').update(token).digest('hex').slice(0, 16);

export const auth = betterAuth({
  appName: 'Brokia',
  baseURL: env.BETTER_AUTH_URL,
  basePath: AUTH_BASE_PATH,
  secret: env.BETTER_AUTH_SECRET,
  trustedOrigins: env.BETTER_AUTH_TRUSTED_ORIGINS,
  database: prismaAdapter(basePrisma, { provider: 'postgresql' }),
  telemetry: { enabled: false },
  logger: {
    level: env.LOG_LEVEL === 'debug' || env.LOG_LEVEL === 'trace' ? 'debug' : 'warn',
    log: (level, message, ...args) => {
      // Só nome e primeira linha de cada argumento: erros do Prisma trazem os dados da
      // operação (ex.: token da sessão), que NUNCA podem ir para o log.
      const extra = args.length > 0 ? { args: args.map(summarizeLogArg) } : {};
      if (level === 'error') log.error(extra, message);
      else if (level === 'warn') log.warn(extra, message);
      else log.debug(extra, message);
    },
  },

  // Rate limit fica no @fastify/rate-limit (store Redis compartilhado entre instâncias).
  rateLimit: { enabled: false },

  emailAndPassword: {
    enabled: true,
    disableSignUp: true, // cadastro só pelo onboarding e pelo aceite de convite
    requireEmailVerification: true,
    minPasswordLength: 10,
    maxPasswordLength: 128,
    autoSignIn: false,
    resetPasswordTokenExpiresIn: ONE_HOUR,
    revokeSessionsOnPasswordReset: true,
    sendResetPassword: async ({ user, url, token }) => {
      await enqueueEmail({
        brokerageId: null,
        userId: user.id,
        template: 'reset-password',
        to: user.email,
        data: { name: user.name, url },
        idempotencyKey: `reset-password:${user.id}:${tokenFingerprint(token)}`,
      });
    },
  },

  emailVerification: {
    sendOnSignUp: false,
    sendOnSignIn: true, // login com e-mail não verificado reenvia o link (403 na resposta)
    autoSignInAfterVerification: false,
    expiresIn: ONE_DAY,
    sendVerificationEmail: async ({ user, url, token }) => {
      await enqueueEmail({
        brokerageId: null,
        userId: user.id,
        template: 'verify-email',
        to: user.email,
        data: { name: user.name, url },
        idempotencyKey: `verify-email:${user.id}:${tokenFingerprint(token)}`,
      });
    },
  },

  user: {
    changeEmail: { enabled: false },
    deleteUser: { enabled: false },
  },

  session: {
    expiresIn: SEVEN_DAYS,
    updateAge: ONE_DAY,
    // Cache curto: membership, papel e status da corretora são sempre relidos no hook da API.
    cookieCache: { enabled: true, maxAge: 5 * 60 },
  },

  advanced: {
    cookiePrefix: 'brokia',
    useSecureCookies: env.isProduction, // em produção: Secure + prefixo __Secure-
    defaultCookieAttributes: { httpOnly: true, sameSite: 'lax', path: '/' },
    // UUID gerado na aplicação: os ids do schema Prisma não têm default no banco
    // (com 'uuid', o Better Auth deixaria o id para o banco gerar).
    database: { generateId: () => randomUUID() },
    ipAddress: { ipAddressHeaders: [CLIENT_IP_HEADER] },
  },

  databaseHooks: {
    account: {
      update: {
        // Troca e redefinição de senha (PRD, seção 8.20). Roda depois do commit; o hash nunca é
        // gravado na auditoria, só o fato. Outras atualizações de conta são ignoradas.
        after: async (account, ctx) => {
          const path = ctx?.path;
          if (path !== '/change-password' && path !== '/reset-password') return;
          try {
            // PLATFORM-SCOPE: auditoria de conta (sem corretora)
            await audit.recordPlatform(basePrisma, {
              action: path === '/change-password' ? 'auth.password_change' : 'auth.password_reset',
              entityType: 'user',
              entityId: account.userId,
              actorType: 'user',
              actorUserId: account.userId,
              ip: ctx?.request?.headers.get(CLIENT_IP_HEADER) ?? null,
              userAgent: ctx?.request?.headers.get('user-agent') ?? null,
            });
          } catch (err) {
            log.error({ err }, 'Falha ao auditar troca de senha');
          }
        },
      },
    },
    session: {
      create: {
        // Corretora ativa = associação mais recente do usuário (null se não tiver nenhuma).
        before: async (session) => {
          if (session.activeOrganizationId) return;
          // PLATFORM-SCOPE: sessão ainda não tem tenant; busca a associação do próprio usuário
          const member = await basePrisma.member.findFirst({
            where: { userId: session.userId, brokerage: { status: 'ACTIVE' } },
            orderBy: { createdAt: 'desc' },
            select: { brokerageId: true },
          });
          return { data: { ...session, activeOrganizationId: member?.brokerageId ?? null } };
        },
        after: async (session) => {
          try {
            // PLATFORM-SCOPE: auditoria de login (a sessão pode não ter corretora ativa)
            await audit.recordPlatform(basePrisma, {
              action: 'auth.login',
              entityType: 'user',
              entityId: session.userId,
              actorType: 'user',
              actorUserId: session.userId,
              brokerageId: (session.activeOrganizationId as string | null | undefined) ?? null,
              ip: session.ipAddress ?? null,
              userAgent: session.userAgent ?? null,
            });
          } catch (err) {
            log.error({ err }, 'Falha ao auditar login');
          }
        },
      },
    },
  },

  plugins: [
    organization({
      ac,
      roles,
      creatorRole: 'owner',
      allowUserToCreateOrganization: false, // corretoras nascem só pelo onboarding
      disableOrganizationDeletion: true,
      invitationExpiresIn: SEVEN_DAYS,
      cancelPendingInvitationsOnReInvite: true,
      requireEmailVerificationOnInvitation: true,
      // Os endpoints de convite do plugin não são expostos (allowlist); os convites passam pelos
      // serviços de /api/v1/invitations. Mantido para qualquer chamada interna usar o mesmo e-mail.
      sendInvitationEmail: async ({
        id,
        email,
        role,
        organization: brokerage,
        invitation,
        inviter,
      }) => {
        await enqueueInvitationEmail({
          invitationId: id,
          email,
          role,
          brokerageId: brokerage.id,
          brokerageName: brokerage.name,
          inviterUserId: inviter.userId,
          inviterName: inviter.user.name,
          expiresAt: invitation.expiresAt,
        });
      },
      schema: {
        organization: {
          modelName: 'brokerage',
          additionalFields: {
            legalName: { type: 'string', required: true, input: false },
            cnpj: { type: 'string', required: true, input: false },
            plan: { type: 'string', required: false, input: false },
            status: { type: 'string', required: false, input: false },
          },
        },
        member: {
          fields: { organizationId: 'brokerageId' },
        },
        invitation: {
          fields: { organizationId: 'brokerageId' },
          additionalFields: {
            partnerId: { type: 'string', required: false, input: false },
          },
        },
        session: {
          fields: { activeOrganizationId: 'activeBrokerageId' },
        },
      },
    }),
    // Superadmin = User.role 'admin'. Impersonação bloqueada: os endpoints não são expostos
    // (allowlist em core/plugins/auth.ts) e o hook de contexto recusa sessões impersonadas.
    admin({
      defaultRole: 'user',
      adminRoles: ['admin'],
      allowImpersonatingAdmins: false,
      bannedUserMessage: 'User is blocked. Contact support.',
    }),
    openAPI({ disableDefaultReference: true }),
  ],
});

export type Auth = typeof auth;
export type AuthSession = NonNullable<Awaited<ReturnType<Auth['api']['getSession']>>>;
