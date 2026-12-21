// Perfil do usuário autenticado (PRD, seções 8.2 e 9.3). Sem dependência do Fastify.
import { isTenantRole, permissionsFor, type PermissionMap } from '@brokia/shared';
import { audit } from '../../shared/audit/audit.service.js';
import { findPortfolioLinks } from '../../shared/auth/portfolio-links.js';
import { basePrisma } from '../../shared/db/base-prisma.js';
import { UnauthenticatedError } from '../../shared/errors/domain-errors.js';
import * as repo from './users.repository.js';
import type { MeResponse, UpdateMeBody, UserResponse } from './users.schemas.js';

/** Quem está chamando: só o usuário da sessão (rotas `access: 'session'`). */
export interface SessionActor {
  userId: string;
  activeBrokerageId: string | null;
  requestId: string;
  ip: string | null;
  userAgent: string | null;
}

type UserRow = NonNullable<Awaited<ReturnType<typeof repo.findUserById>>>;

function toUserResponse(user: UserRow): UserResponse {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    emailVerified: user.emailVerified,
    image: user.image,
    createdAt: user.createdAt.toISOString(),
  };
}

export async function getMe(actor: SessionActor): Promise<MeResponse> {
  // PLATFORM-SCOPE: perfil e associações do próprio usuário autenticado
  const [user, memberships] = await Promise.all([
    repo.findUserById(basePrisma, actor.userId),
    repo.listMemberships(basePrisma, actor.userId),
  ]);
  if (!user) throw new UnauthenticatedError();

  const brokerages = memberships
    .filter((m) => isTenantRole(m.role))
    .map((m) => ({
      id: m.brokerage.id,
      name: m.brokerage.name,
      status: m.brokerage.status,
      role: m.role as MeResponse['brokerages'][number]['role'],
    }));

  const active = actor.activeBrokerageId
    ? memberships.find((m) => m.brokerage.id === actor.activeBrokerageId)
    : undefined;
  const role = active && isTenantRole(active.role) ? active.role : null;

  let agentId: string | null = null;
  let producerId: string | null = null;
  let permissions: PermissionMap = {};
  if (active && role && active.brokerage.status === 'ACTIVE') {
    // PLATFORM-SCOPE: vínculos do próprio usuário, filtrados pela corretora ativa da sessão
    ({ agentId, producerId } = await findPortfolioLinks(
      basePrisma,
      active.brokerage.id,
      actor.userId,
    ));
    permissions = permissionsFor(role);
  }

  return {
    user: toUserResponse(user),
    brokerage: active && role ? active.brokerage : null,
    role,
    agentId,
    producerId,
    permissions: permissions as MeResponse['permissions'],
    isSuperadmin: user.role === 'admin',
    brokerages,
  };
}

export async function updateMe(actor: SessionActor, input: UpdateMeBody): Promise<UserResponse> {
  // PLATFORM-SCOPE: o usuário só altera o próprio nome
  const updated = await basePrisma.$transaction(async (tx) => {
    const before = await repo.findUserById(tx, actor.userId);
    if (!before) throw new UnauthenticatedError();
    const after = await repo.updateUserName(tx, actor.userId, input.name);
    await audit.recordPlatform(tx, {
      action: 'user.update_profile',
      entityType: 'user',
      entityId: actor.userId,
      actorType: 'user',
      actorUserId: actor.userId,
      brokerageId: actor.activeBrokerageId,
      before: { name: before.name },
      after: { name: after.name },
      ip: actor.ip,
      userAgent: actor.userAgent,
      requestId: actor.requestId,
    });
    return after;
  });
  return toUserResponse(updated);
}
