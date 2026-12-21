// Membros da corretora (PRD, seção 8.2). Sem dependência do Fastify.
// Member, Session e User não têm tenant: o cliente base é usado com filtro explícito pelo
// brokerageId do contexto, que vem SEMPRE da sessão.
import {
  isTenantRole,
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
import { assertCanAssignRole, assertPortfolioLink, canManageMember } from './member-rules.js';
import * as repo from './members.repository.js';

type Tx = Prisma.TransactionClient;
type Links = { agentId: string | null; producerId: string | null };

const MEMBER_NOT_FOUND = 'Membro não encontrado.';

function toMemberResponse(row: repo.MemberRow, links: Links): MemberResponse {
  return {
    id: row.id,
    userId: row.userId,
    name: row.user.name,
    email: row.user.email,
    role: isTenantRole(row.role) ? row.role : 'staff',
    agentId: links.agentId,
    producerId: links.producerId,
    createdAt: row.createdAt.toISOString(),
  };
}

async function withLinks(db: Tx | typeof basePrisma, brokerageId: string, row: repo.MemberRow) {
  const links = await repo.portfolioLinks(db, brokerageId, [row.userId]);
  return toMemberResponse(row, links.get(row.userId)!);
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
    rows.map((row) => toMemberResponse(row, links.get(row.userId)!)),
    total,
    query,
  );
}

/** Vincula agente/produtor ao usuário, conferindo que o cadastro existe, está ativo e livre. */
async function applyPortfolioLink(
  tx: Tx,
  brokerageId: string,
  userId: string,
  input: { agentId?: string | null; producerId?: string | null },
): Promise<void> {
  if (input.agentId) {
    const agent = await repo.findLinkableAgent(tx, brokerageId, input.agentId);
    if (!agent || agent.status !== 'ACTIVE')
      throw new ValidationError('Agente inválido ou inativo.');
    if (agent.userId && agent.userId !== userId) {
      throw new ConflictError('Este agente já está vinculado a outro usuário.');
    }
    if (!(await repo.linkAgent(tx, brokerageId, input.agentId, userId))) {
      throw new ConflictError('Este agente já está vinculado a outro usuário.');
    }
  }
  if (input.producerId) {
    const producer = await repo.findLinkableProducer(tx, brokerageId, input.producerId);
    if (!producer || producer.status !== 'ACTIVE') {
      throw new ValidationError('Produtor inválido ou inativo.');
    }
    if (producer.userId && producer.userId !== userId) {
      throw new ConflictError('Este produtor já está vinculado a outro usuário.');
    }
    if (!(await repo.linkProducer(tx, brokerageId, input.producerId, userId))) {
      throw new ConflictError('Este produtor já está vinculado a outro usuário.');
    }
  }
}

/** Usado também pelo aceite de convite: mesmo conjunto de verificações. */
export const linkPortfolio = applyPortfolioLink;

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

    const before = (await repo.portfolioLinks(tx, ctx.brokerageId, [target.userId])).get(
      target.userId,
    )!;
    // Sai de agente/produtor (ou troca o cadastro vinculado): desfaz o vínculo anterior.
    await repo.unlinkPortfolio(tx, ctx.brokerageId, target.userId, {
      agent: Boolean(before.agentId) && before.agentId !== (input.agentId ?? null),
      producer: Boolean(before.producerId) && before.producerId !== (input.producerId ?? null),
    });
    await applyPortfolioLink(tx, ctx.brokerageId, target.userId, input);
    const updated = await repo.updateRole(tx, ctx.brokerageId, memberId, input.role);
    const after = await withLinks(tx, ctx.brokerageId, updated);

    await audit.record(tx, ctx, {
      action: 'member.update_role',
      entityType: 'member',
      entityId: memberId,
      before: { role: target.role, ...before },
      after: { role: after.role, agentId: after.agentId, producerId: after.producerId },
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
    await repo.unlinkPortfolio(tx, ctx.brokerageId, target.userId, { agent: true, producer: true });
    const newOwner = await repo.updateRole(tx, ctx.brokerageId, target.id, 'owner');
    await repo.updateRole(tx, ctx.brokerageId, current.id, 'admin');

    await audit.record(tx, ctx, {
      action: 'member.transfer_ownership',
      entityType: 'member',
      entityId: target.id,
      before: { ownerMemberId: current.id, targetRole: target.role },
      after: { ownerMemberId: target.id, previousOwnerRole: 'admin' },
    });
    return toMemberResponse(newOwner, { agentId: null, producerId: null });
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

    const links = (await repo.portfolioLinks(tx, ctx.brokerageId, [target.userId])).get(
      target.userId,
    )!;
    await repo.unlinkPortfolio(tx, ctx.brokerageId, target.userId, { agent: true, producer: true });
    await repo.deleteMember(tx, ctx.brokerageId, memberId);
    await repo.clearActiveBrokerage(tx, ctx.brokerageId, target.userId);

    await audit.record(tx, ctx, {
      action: 'member.remove',
      entityType: 'member',
      entityId: memberId,
      before: { userId: target.userId, email: target.user.email, role: target.role, ...links },
    });
  });
}
