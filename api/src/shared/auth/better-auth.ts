// Configuração do Better Auth (PRD, seções 5.4, 8.2 e 13.2).
// Única peça que usa basePrisma para sessão, conta e verificação: o adapter não tem tenant.
import { createHash, randomUUID } from 'node:crypto';
import { betterAuth } from 'better-auth';
import { prismaAdapter } from 'better-auth/adapters/prisma';
import { admin } from 'better-auth/plugins/admin';
import { openAPI } from 'better-auth/plugins/open-api';
import { organization } from 'better-auth/plugins/organization';
import { ac, isTenantRole, roles, ROLE_LABELS } from '@brokia/shared';
import { env } from '../../core/config/env.js';
import { createLogger } from '../../core/logger.js';
import { basePrisma } from '../db/base-prisma.js';
import { audit } from '../audit/audit.service.js';
import { enqueueEmail } from '../email/email.service.js';
import { formatDateOnly } from '../date/date.js';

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
      sendInvitationEmail: async ({
        id,
        email,
        role,
        organization: brokerage,
        invitation,
        inviter,
      }) => {
        await enqueueEmail({
          brokerageId: brokerage.id,
          userId: inviter.userId,
          template: 'invitation',
          to: email,
          data: {
            inviterName: inviter.user.name,
            brokerageName: brokerage.name,
            roleLabel: isTenantRole(role) ? ROLE_LABELS[role] : role,
            url: `${env.APP_URL}/invite/${id}`,
            expiresAt: formatDateOnly(invitation.expiresAt),
          },
          idempotencyKey: `invitation:${id}:${invitation.expiresAt.getTime()}`,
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
            agentId: { type: 'string', required: false, input: true },
            producerId: { type: 'string', required: false, input: true },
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
      bannedUserMessage: 'Usuário bloqueado. Contate o suporte.',
    }),
    openAPI({ disableDefaultReference: true }),
  ],
});

export type Auth = typeof auth;
export type AuthSession = NonNullable<Awaited<ReturnType<Auth['api']['getSession']>>>;
