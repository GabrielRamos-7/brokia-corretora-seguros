// Monta o RequestContext de um usuário dentro de uma corretora, com as mesmas verificações
// para requisições HTTP (hook de autenticação) e jobs (PRD, seções 5.4.2 e 5.4.5).
import { basePrisma } from '../db/base-prisma.js';
import {
  BrokerageSuspendedError,
  ForbiddenError,
  TenantRequiredError,
  UnauthenticatedError,
} from '../errors/domain-errors.js';
import type { RequestContext, TenantRole } from './request-context.js';

const TENANT_ROLES: readonly TenantRole[] = [
  'owner',
  'admin',
  'manager',
  'staff',
  'agent',
  'producer',
];

export interface ResolveUserContextInput {
  userId: string;
  brokerageId: string | null | undefined;
  requestId: string;
  ip?: string | null;
  userAgent?: string | null;
}

export function isUserBanned(user: { banned: boolean | null; banExpires: Date | null }): boolean {
  return user.banned === true && (!user.banExpires || user.banExpires.getTime() > Date.now());
}

export async function resolveUserContext(input: ResolveUserContextInput): Promise<RequestContext> {
  const { userId, brokerageId, requestId } = input;
  if (!brokerageId) throw new TenantRequiredError();

  // PLATFORM-SCOPE: resolução de usuário e associação antes de existir contexto de tenant
  const user = await basePrisma.user.findUnique({
    where: { id: userId },
    select: { id: true, role: true, banned: true, banExpires: true },
  });
  if (!user) throw new UnauthenticatedError();
  if (isUserBanned(user)) throw new ForbiddenError('Usuário bloqueado.');

  // PLATFORM-SCOPE: associação do usuário à corretora
  const member = await basePrisma.member.findUnique({
    where: { brokerageId_userId: { brokerageId, userId } },
    select: { role: true, brokerage: { select: { status: true } } },
  });
  if (!member) throw new TenantRequiredError();
  if (member.brokerage.status === 'SUSPENDED') throw new BrokerageSuspendedError();

  const role = member.role as TenantRole;
  if (!TENANT_ROLES.includes(role)) throw new TenantRequiredError();

  // PLATFORM-SCOPE: vínculos de carteira do usuário nesta corretora (filtro explícito)
  const [agent, producer] = await Promise.all([
    basePrisma.agent.findFirst({
      where: { brokerageId, userId, status: 'ACTIVE' },
      select: { id: true },
    }),
    basePrisma.producer.findFirst({
      where: { brokerageId, userId, status: 'ACTIVE' },
      select: { id: true },
    }),
  ]);

  return {
    requestId,
    actor: 'user',
    userId,
    brokerageId,
    role,
    agentId: agent?.id ?? null,
    producerId: producer?.id ?? null,
    isSuperadmin: user.role === 'admin',
    ip: input.ip ?? null,
    userAgent: input.userAgent ?? null,
  };
}
