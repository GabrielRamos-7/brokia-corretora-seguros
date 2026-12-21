// Agentes e produtores (PRD, seção 8.5; D-89). Sem Fastify.
import {
  normalizeDocument,
  type PartnerCreateBody,
  type PartnerKind,
  type PartnerResponse,
  type PartnersFilter,
  type PartnerUpdateBody,
  type PersonType,
} from '@brokia/shared';
import type { Prisma } from '../../generated/prisma/client.js';
import { audit } from '../../shared/audit/audit.service.js';
import { assertCan } from '../../shared/auth/assert-can.js';
import { buildPortfolioScope } from '../../shared/auth/portfolio-scope.js';
import type { RequestContext } from '../../shared/context/request-context.js';
import { basePrisma } from '../../shared/db/base-prisma.js';
import { isUniqueViolation } from '../../shared/db/prisma-errors.js';
import { getTenantPrisma, type TenantClient } from '../../shared/db/tenant-prisma.js';
import {
  ConflictError,
  NotFoundError,
  RequestValidationError,
  ValidationError,
} from '../../shared/errors/domain-errors.js';
import {
  buildPage,
  toSkipTake,
  type Page,
  type PaginationQuery,
  type Sort,
} from '../../shared/http/pagination.js';
import { D, toApi } from '../../shared/money/money.js';
import * as repo from './partners.repository.js';

const NOT_FOUND = 'Agente ou produtor não encontrado.';
const DOCUMENT_TAKEN = 'Já existe um agente ou produtor com este CPF/CNPJ nesta corretora.';
const USER_TAKEN = 'Este usuário já está vinculado a outro cadastro.';
const SHARE_LIMIT =
  'A soma dos repasses do agente e do produtor não pode ultrapassar 100% da comissão.';
const INVALID_AGENT = 'Agente inválido ou inativo.';

type UserInfo = { id: string; name: string; email: string };

function toResponse(
  row: repo.PartnerRow,
  users: Map<string, UserInfo>,
  producers?: Awaited<ReturnType<typeof repo.listProducersOfAgent>>,
): PartnerResponse {
  const { parentId: _parentId, userId, commissionSharePercent, ...rest } = row;
  void _parentId;
  return {
    ...rest,
    commissionSharePercent: toApi(commissionSharePercent),
    parent: row.parent,
    user: userId ? (users.get(userId) ?? null) : null,
    ...(producers
      ? {
          producers: producers.map((p) => ({
            ...p,
            commissionSharePercent: toApi(p.commissionSharePercent),
          })),
        }
      : {}),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

async function usersOf(rows: readonly repo.PartnerRow[]): Promise<Map<string, UserInfo>> {
  const ids = rows.map((r) => r.userId).filter((id): id is string => Boolean(id));
  // PLATFORM-SCOPE: usuários vinculados a parceiros deste tenant (ids vindos do tenant)
  const users = await repo.findUsers(basePrisma, ids);
  return new Map(users.map((u) => [u.id, u]));
}

function snapshot(row: repo.PartnerRow): Record<string, unknown> {
  const { parent, ...rest } = row;
  return { ...rest, parentName: parent?.name ?? null };
}

/** CPF ou CNPJ conforme o tipo; formato inválido → 400 no campo `document`. */
function documentFor(type: PersonType, value: string | null | undefined) {
  if (value == null) return value;
  const document = normalizeDocument(type, value);
  if (!document) {
    throw new RequestValidationError([
      {
        path: 'body.document',
        message: type === 'INDIVIDUAL' ? 'CPF inválido.' : 'CNPJ inválido.',
      },
    ]);
  }
  return document;
}

function assertKindRules(kind: PartnerKind, type: PersonType, parentId: string | null) {
  if (kind === 'PRODUCER' && type !== 'INDIVIDUAL') {
    throw new ValidationError('Produtor é sempre pessoa física, com CPF.');
  }
  if (kind === 'AGENT' && parentId) {
    throw new ValidationError('Só produtores podem estar ligados a um agente.');
  }
}

/** Agente ativo da corretora que pode ser pai de um produtor. */
async function findActiveAgent(db: TenantClient, agentId: string) {
  const agent = await repo.findPartner(db, agentId, { kind: 'all' });
  if (!agent || agent.kind !== 'AGENT' || agent.status !== 'ACTIVE') {
    throw new ValidationError(INVALID_AGENT);
  }
  return agent;
}

/** agente + produtor ≤ 100% (PRD, seção 8.5). */
function assertShareLimit(
  agentShare: Prisma.Decimal | string,
  producerShare: Prisma.Decimal | string,
) {
  if (new D(agentShare.toString()).plus(producerShare.toString()).greaterThan(100)) {
    throw new ValidationError(SHARE_LIMIT);
  }
}

async function assertDocumentFree(
  db: TenantClient,
  document: string | null | undefined,
  id?: string,
) {
  if (document && (await repo.findByDocument(db, document, id))) {
    throw new ConflictError(DOCUMENT_TAKEN);
  }
}

/**
 * Vínculo de usuário pelo PATCH: membro da corretora com o papel do tipo do cadastro e ainda sem
 * vínculo. O aceite de convite faz o mesmo vínculo pelo módulo de membros.
 */
async function assertUserLinkable(
  db: TenantClient,
  ctx: RequestContext,
  partner: { id: string; kind: PartnerKind; status: string },
  userId: string,
) {
  if (partner.status !== 'ACTIVE') {
    throw new ValidationError('Ative o cadastro antes de vincular um usuário.');
  }
  // PLATFORM-SCOPE: associação do usuário a esta corretora (filtro explícito)
  const member = await repo.findMemberRole(basePrisma, ctx.brokerageId, userId);
  const expected = partner.kind === 'AGENT' ? 'agent' : 'producer';
  if (!member || member.role !== expected) {
    throw new ValidationError(
      `O usuário precisa ser membro da corretora com o papel ${expected === 'agent' ? 'Agente' : 'Produtor'}.`,
    );
  }
  if (await repo.findByUser(db, userId, partner.id)) throw new ConflictError(USER_TAKEN);
}

async function rethrowUnique(error: unknown, document?: string | null): Promise<never> {
  if (isUniqueViolation(error)) throw new ConflictError(document ? DOCUMENT_TAKEN : USER_TAKEN);
  throw error;
}

export async function list(
  ctx: RequestContext,
  query: PaginationQuery & PartnersFilter & { sort: Sort<'name' | 'createdAt'> },
): Promise<Page<PartnerResponse>> {
  assertCan(ctx, 'partner', 'read');
  const [rows, total] = await repo.listPartners(
    getTenantPrisma(ctx),
    buildPortfolioScope(ctx),
    {
      kind: query.kind,
      q: query.q,
      status: query.status,
      type: query.type,
      parentId: query.parentId,
    },
    query.sort,
    toSkipTake(query),
  );
  const users = await usersOf(rows);
  return buildPage(
    rows.map((row) => toResponse(row, users)),
    total,
    query,
  );
}

export async function getById(ctx: RequestContext, id: string): Promise<PartnerResponse> {
  assertCan(ctx, 'partner', 'read');
  const db = getTenantPrisma(ctx);
  const row = await repo.findPartner(db, id, buildPortfolioScope(ctx));
  if (!row) throw new NotFoundError(NOT_FOUND);
  const producers = row.kind === 'AGENT' ? await repo.listProducersOfAgent(db, id) : undefined;
  return toResponse(row, await usersOf([row]), producers);
}

export async function create(
  ctx: RequestContext,
  input: PartnerCreateBody,
): Promise<PartnerResponse> {
  assertCan(ctx, 'partner', 'create');
  const type = input.type ?? 'INDIVIDUAL';
  const parentId = input.parentId ?? null;
  assertKindRules(input.kind, type, parentId);
  const document = documentFor(type, input.document);
  const share = input.commissionSharePercent ?? '0';

  try {
    return await getTenantPrisma(ctx).$transaction(async (tx) => {
      if (parentId) {
        const agent = await findActiveAgent(tx, parentId);
        assertShareLimit(agent.commissionSharePercent, share);
      }
      await assertDocumentFree(tx, document);

      const row = await repo.createPartner(tx, {
        kind: input.kind,
        type,
        name: input.name,
        parentId,
        document: document ?? null,
        email: input.email ?? null,
        phone: input.phone ?? null,
        susepCode: input.susepCode ?? null,
        commissionSharePercent: share,
        pixKey: input.pixKey ?? null,
        notes: input.notes ?? null,
      });
      await audit.record(tx, ctx, {
        action: 'partner.create',
        entityType: 'partner',
        entityId: row.id,
        after: snapshot(row),
      });
      return toResponse(row, new Map(), input.kind === 'AGENT' ? [] : undefined);
    });
  } catch (error) {
    return rethrowUnique(error, document);
  }
}

export async function update(
  ctx: RequestContext,
  id: string,
  input: PartnerUpdateBody,
): Promise<PartnerResponse> {
  assertCan(ctx, 'partner', 'update');
  const db = getTenantPrisma(ctx);
  let document: string | null | undefined;

  try {
    const row = await db.$transaction(async (tx) => {
      const before = await repo.findPartner(tx, id, { kind: 'all' });
      if (!before) throw new NotFoundError(NOT_FOUND);

      const type = input.type ?? before.type;
      const parentId = input.parentId === undefined ? before.parentId : input.parentId;
      assertKindRules(before.kind, type, parentId);

      // Trocar o tipo revalida o documento atual (CPF ↔ CNPJ).
      if (input.document !== undefined) {
        document = documentFor(type, input.document);
      } else if (input.type && input.type !== before.type && before.document) {
        if (!normalizeDocument(type, before.document)) {
          throw new ValidationError(
            'O documento atual não corresponde ao novo tipo de pessoa. Informe o novo documento.',
          );
        }
      }
      await assertDocumentFree(tx, document, id);

      const share = input.commissionSharePercent ?? before.commissionSharePercent.toString();
      const shareChanged = !new D(share).equals(before.commissionSharePercent.toString());
      const reactivated = input.status === 'ACTIVE' && before.status !== 'ACTIVE';

      if (before.kind === 'PRODUCER' && parentId) {
        const parentChanged = parentId !== before.parentId;
        // Trocar de agente exige um agente ativo; mudar o percentual revalida o limite.
        const agent = parentChanged
          ? await findActiveAgent(tx, parentId)
          : await repo.findPartner(tx, parentId, { kind: 'all' });
        if (agent && (parentChanged || shareChanged || reactivated)) {
          assertShareLimit(agent.commissionSharePercent, share);
        }
      }
      if (before.kind === 'AGENT' && (shareChanged || reactivated)) {
        const maxProducer = await repo.maxActiveProducerShare(tx, id);
        if (maxProducer) assertShareLimit(share, maxProducer);
      }

      // Inativar mantém o vínculo: o usuário só perde o escopo (findPortfolioLinks considera apenas
      // cadastros ativos) e volta a ver a carteira se o cadastro for reativado.
      if (input.userId) {
        await assertUserLinkable(
          tx,
          ctx,
          { id, kind: before.kind, status: input.status ?? before.status },
          input.userId,
        );
      }

      const { document: _document, ...fields } = input;
      void _document;
      const after = await repo.updatePartner(tx, id, {
        ...fields,
        ...(document !== undefined ? { document } : {}),
      });
      await audit.record(tx, ctx, {
        action: 'partner.update',
        entityType: 'partner',
        entityId: id,
        before: snapshot(before),
        after: snapshot(after),
      });
      return after;
    });
    const producers = row.kind === 'AGENT' ? await repo.listProducersOfAgent(db, id) : undefined;
    return toResponse(row, await usersOf([row]), producers);
  } catch (error) {
    return rethrowUnique(error, document);
  }
}

export async function remove(ctx: RequestContext, id: string): Promise<void> {
  assertCan(ctx, 'partner', 'deactivate');
  await getTenantPrisma(ctx).$transaction(async (tx) => {
    const row = await repo.findPartner(tx, id, { kind: 'all' });
    if (!row) throw new NotFoundError(NOT_FOUND);
    const counts = await repo.usage(tx, id);
    if (counts && counts.children > 0) {
      throw new ConflictError(
        'Agente com produtores vinculados; mova ou exclua os produtores, ou inative o agente.',
      );
    }
    const { children: _children, ...links } = counts ?? { children: 0 };
    void _children;
    if (Object.values(links).some((count) => count > 0)) {
      throw new ConflictError(
        'Cadastro possui clientes, propostas, apólices, negociações ou repasses; inative-o em vez de excluir.',
      );
    }
    await repo.deletePartner(tx, id);
    await audit.record(tx, ctx, {
      action: 'partner.delete',
      entityType: 'partner',
      entityId: id,
      before: snapshot(row),
    });
  });
}
