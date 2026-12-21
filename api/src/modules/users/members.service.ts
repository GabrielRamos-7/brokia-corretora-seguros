// Membros da corretora (PRD, seção 8.2). Sem dependência do Fastify.
// Member, Session e User não têm tenant: o cliente base é usado com filtro explícito pelo
// brokerageId do contexto, que vem SEMPRE da sessão.
import {
  isTenantRole,
  type AssignableRole,
  type MemberResponse,
  type TransferOwnershipBody,
  type UpdateMemberBody,
} from '@brokia/shared';
import type { Prisma } from '../../generated/prisma/client.js';
import { audit } from '../../shared/audit/audit.service.js';
import { assertCan } from '../../shared/auth/assert-can.js';
import type { RequestContext } from '../../shared/context/request-context.js';
import { basePrisma } from '../../shared/db/base-prisma.js';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from '../../shared/errors/domain-errors.js';
import {
  buildPage,
  toSkipTake,
  type Page,
  type PaginationQuery,
} from '../../shared/http/pagination.js';
import {
  assertCanAssignRole,
  assertPortfolioLink,
  canManageMember,
  partnerKindFor,
} from './member-rules.js';
import * as repo from './members.repository.js';

type Tx = Prisma.TransactionClient;

const MEMBER_NOT_FOUND = 'Membro não encontrado.';

function toMemberResponse(row: repo.MemberRow, partnerId: string | null): MemberResponse {
  return {
    id: row.id,
    userId: row.userId,
    name: row.user.name,
    email: row.user.email,
    role: isTenantRole(row.role) ? row.role : 'staff',
    partnerId,
    createdAt: row.createdAt.toISOString(),
  };
}

async function withLinks(db: Tx | typeof basePrisma, brokerageId: string, row: repo.MemberRow) {
  const links = await repo.portfolioLinks(db, brokerageId, [row.userId]);
  return toMemberResponse(row, links.get(row.userId) ?? null);
}

export async function list(
  ctx: RequestContext,
  query: PaginationQuery & { q?: string; role?: string },
): Promise<Page<MemberResponse>> {
  assertCan(ctx, 'member', 'read');
  // PLATFORM-SCOPE: membros filtrados pelo brokerageId do contexto
  const [rows, total] = await repo.listMembers(
    basePrisma,
    ctx.brokerageId,
    { q: query.q, role: query.role },
    toSkipTake(query),
  );
  // PLATFORM-SCOPE: vínculos de carteira filtrados pelo brokerageId do contexto
  const links = await repo.portfolioLinks(
    basePrisma,
    ctx.brokerageId,
    rows.map((r) => r.userId),
  );
  return buildPage(
    rows.map((row) => toMemberResponse(row, links.get(row.userId) ?? null)),
    total,
    query,
  );
}

/**
 * Parceiro que pode ser vinculado a `userId` com o papel `role`: da corretora, ativo, do tipo
 * do papel e livre (ou já deste usuário). Sem `userId` (convite), precisa estar livre.
 * Usado por membros e convites.
 */
export async function assertPartnerAvailable(
  tx: Tx,
  brokerageId: string,
  input: { role: AssignableRole; partnerId?: string | null; userId?: string },
): Promise<void> {
  const kind = partnerKindFor(input.role);
  if (!kind || !input.partnerId) return;
  const partner = await repo.findPartner(tx, brokerageId, input.partnerId);
  if (!partner || partner.status !== 'ACTIVE') {
    throw new ValidationError(
      kind === 'AGENT' ? 'Agente inválido ou inativo.' : 'Produtor inválido ou inativo.',
    );
  }
  if (partner.kind !== kind) {
    throw new ValidationError(
      kind === 'AGENT'
        ? 'Para o papel Agente, informe um cadastro de agente.'
        : 'Para o papel Produtor, informe um cadastro de produtor.',
    );
  }
  if (partner.userId && partner.userId !== input.userId) {
    throw new ConflictError('Este cadastro já está vinculado a outro usuário.');
  }
}

/** Vincula o parceiro do papel ao usuário (membros e aceite de convite). */
export async function linkPortfolio(
  tx: Tx,
  brokerageId: string,
  userId: string,
  input: { role: AssignableRole; partnerId?: string | null },
): Promise<void> {
  if (!partnerKindFor(input.role) || !input.partnerId) return;
  await assertPartnerAvailable(tx, brokerageId, { ...input, userId });
  if (!(await repo.linkPartner(tx, brokerageId, input.partnerId, userId))) {
    throw new ConflictError('Este cadastro já está vinculado a outro usuário.');
  }
}

export async function updateRole(
  ctx: RequestContext,
  memberId: string,
  input: UpdateMemberBody,
): Promise<MemberResponse> {
  assertCan(ctx, 'member', 'update');
  assertPortfolioLink(input);

  // PLATFORM-SCOPE: membros e vínculos filtrados pelo brokerageId do contexto
  return basePrisma.$transaction(async (tx) => {
    const target = await repo.findMember(tx, ctx.brokerageId, memberId);
    if (!target) throw new NotFoundError(MEMBER_NOT_FOUND);
    if (target.userId === ctx.userId) {
      throw new ValidationError('Você não pode alterar o próprio papel.');
    }
    if (target.role === 'owner') {
      throw new ValidationError(
        'O papel do proprietário só muda pela transferência de titularidade.',
      );
    }
    if (!canManageMember(ctx.role, target.role)) {
      throw new ForbiddenError('Seu papel não permite alterar este membro.');
    }
    assertCanAssignRole(ctx, input.role);

    const beforePartnerId =
      (await repo.portfolioLinks(tx, ctx.brokerageId, [target.userId])).get(target.userId) ?? null;
    // Sai de agente/produtor (ou troca o cadastro vinculado): desfaz o vínculo anterior.
    if (beforePartnerId && beforePartnerId !== (input.partnerId ?? null)) {
      await repo.unlinkPartner(tx, ctx.brokerageId, target.userId);
    }
    await linkPortfolio(tx, ctx.brokerageId, target.userId, input);
    const updated = await repo.updateRole(tx, ctx.brokerageId, memberId, input.role);
    const after = await withLinks(tx, ctx.brokerageId, updated);

    await audit.record(tx, ctx, {
      action: 'member.update_role',
      entityType: 'member',
      entityId: memberId,
      before: { role: target.role, partnerId: beforePartnerId },
      after: { role: after.role, partnerId: after.partnerId },
    });
    return after;
  });
}

export async function transferOwnership(
  ctx: RequestContext,
  input: TransferOwnershipBody,
): Promise<MemberResponse> {
  assertCan(ctx, 'member', 'transfer-ownership');
  if (!ctx.userId) throw new ForbiddenError();
  const actorUserId = ctx.userId;

  // PLATFORM-SCOPE: membros filtrados pelo brokerageId do contexto
  return basePrisma.$transaction(async (tx) => {
    const current = await repo.findMemberByUser(tx, ctx.brokerageId, actorUserId);
    if (!current || current.role !== 'owner') throw new ForbiddenError();
    const target = await repo.findMember(tx, ctx.brokerageId, input.memberId);
    if (!target) throw new NotFoundError(MEMBER_NOT_FOUND);
    if (target.id === current.id) {
      throw new ValidationError('Você já é o proprietário desta corretora.');
    }

    // O novo dono deixa de ser agente/produtor: o escopo de carteira não se aplica ao owner.
    await repo.unlinkPartner(tx, ctx.brokerageId, target.userId);
    const newOwner = await repo.updateRole(tx, ctx.brokerageId, target.id, 'owner');
    await repo.updateRole(tx, ctx.brokerageId, current.id, 'admin');

    await audit.record(tx, ctx, {
      action: 'member.transfer_ownership',
      entityType: 'member',
      entityId: target.id,
      before: { ownerMemberId: current.id, targetRole: target.role },
      after: { ownerMemberId: target.id, previousOwnerRole: 'admin' },
    });
    return toMemberResponse(newOwner, null);
  });
}

export async function remove(ctx: RequestContext, memberId: string): Promise<void> {
  assertCan(ctx, 'member', 'delete');

  // PLATFORM-SCOPE: membros, vínculos e sessões filtrados pelo brokerageId do contexto
  await basePrisma.$transaction(async (tx) => {
    const target = await repo.findMember(tx, ctx.brokerageId, memberId);
    if (!target) throw new NotFoundError(MEMBER_NOT_FOUND);
    if (target.role === 'owner') {
      throw new ValidationError(
        'O proprietário não pode ser removido. Transfira a titularidade antes.',
      );
    }
    if (target.userId === ctx.userId) {
      throw new ValidationError('Você não pode remover a si mesmo.');
    }
    if (!canManageMember(ctx.role, target.role)) {
      throw new ForbiddenError('Seu papel não permite remover este membro.');
    }

    const partnerId =
      (await repo.portfolioLinks(tx, ctx.brokerageId, [target.userId])).get(target.userId) ?? null;
    await repo.unlinkPartner(tx, ctx.brokerageId, target.userId);
    await repo.deleteMember(tx, ctx.brokerageId, memberId);
    await repo.clearActiveBrokerage(tx, ctx.brokerageId, target.userId);

    await audit.record(tx, ctx, {
      action: 'member.remove',
      entityType: 'member',
      entityId: memberId,
      before: { userId: target.userId, email: target.user.email, role: target.role, partnerId },
    });
  });
}
