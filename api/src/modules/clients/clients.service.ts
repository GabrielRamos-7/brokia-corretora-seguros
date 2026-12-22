// Clientes (PRD, seção 8.3). Regras, autorização fina e escopo de carteira; sem Fastify.
import type {
  ClientCreateBody,
  ClientListItem,
  ClientResponse,
  ClientsFilter,
  ClientUpdateBody,
  PersonType,
} from '@brokia/shared';
import type { Prisma } from '../../generated/prisma/client.js';
import { audit } from '../../shared/audit/audit.service.js';
import { assertCan } from '../../shared/auth/assert-can.js';
import { buildPortfolioScope } from '../../shared/auth/portfolio-scope.js';
import type { RequestContext } from '../../shared/context/request-context.js';
import { formatDateOnly, parseDateOnly } from '../../shared/date/date.js';
import { isUniqueViolation } from '../../shared/db/prisma-errors.js';
import { getTenantPrisma, type TenantClient } from '../../shared/db/tenant-prisma.js';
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
  type Sort,
} from '../../shared/http/pagination.js';
import * as repo from './clients.repository.js';

const NOT_FOUND = 'Client not found.';
const DOCUMENT_TAKEN = 'A client with this CPF/CNPJ already exists in this brokerage.';
const HAS_LINKS = 'The client has linked records; deactivate it instead of deleting.';

function toListItem(row: repo.ClientListRow): ClientListItem {
  return {
    id: row.id,
    type: row.type,
    name: row.name,
    tradeName: row.tradeName,
    document: row.document,
    email: row.email,
    phone: row.phone,
    mobile: row.mobile,
    city: row.city,
    state: row.state,
    status: row.status,
    producer: row.producer ? { id: row.producer.id, name: row.producer.name } : null,
    createdAt: row.createdAt.toISOString(),
  };
}

async function toResponse(db: TenantClient, row: repo.ClientDetailRow): Promise<ClientResponse> {
  const summary = await repo.findAiSummary(db, row.id);
  return {
    ...toListItem(row),
    birthDate: row.birthDate ? formatDateOnly(row.birthDate) : null,
    occupation: row.occupation,
    stateRegistration: row.stateRegistration,
    zipCode: row.zipCode,
    street: row.street,
    number: row.number,
    complement: row.complement,
    district: row.district,
    notes: row.notes,
    agent: row.producer?.parent ?? null,
    counts: { ...row._count },
    aiSummary: summary
      ? {
          status: summary.status,
          content: summary.content,
          error: summary.error,
          requestedAt: summary.requestedAt?.toISOString() ?? null,
          generatedAt: summary.generatedAt?.toISOString() ?? null,
        }
      : null,
    updatedAt: row.updatedAt.toISOString(),
  };
}

/** Snapshot auditável (sem contadores nem resumo). */
function snapshot(row: repo.ClientDetailRow): Record<string, unknown> {
  const { _count: _ignored, producer, ...rest } = row;
  void _ignored;
  return { ...rest, producerName: producer?.name ?? null };
}

/**
 * Produtor responsável pelo cliente conforme o papel (PRD, seção 8.3):
 * - `producer`: sempre o produtor do próprio usuário;
 * - `agent`: obrigatório e precisa ser um produtor ativo do agente;
 * - demais papéis: opcional, produtor ativo da corretora.
 * `undefined` = não mexer (edição sem `producerId`). Reusado por propostas e negociações.
 */
export async function resolveResponsibleProducer(
  db: TenantClient,
  ctx: RequestContext,
  requested: string | null | undefined,
  current?: string | null,
): Promise<string | null | undefined> {
  if (ctx.role === 'producer') {
    if (!ctx.producerId) {
      throw new ForbiddenError('Your user is not linked to a producer record.');
    }
    return current === undefined || requested !== undefined ? ctx.producerId : undefined;
  }

  const isAgent = ctx.role === 'agent';
  if (isAgent && !ctx.agentId) {
    throw new ForbiddenError('Your user is not linked to an agent record.');
  }
  if (requested === undefined) {
    if (isAgent && current === undefined) {
      throw new ValidationError('Provide the producer responsible for the client.');
    }
    return undefined;
  }
  if (requested === null) {
    if (isAgent) throw new ValidationError('Provide the producer responsible for the client.');
    return null;
  }
  // Mantido como está: não revalida um produtor que ficou inativo depois.
  if (requested === current) return requested;

  const producer = await repo.findProducer(db, requested);
  if (!producer || producer.status !== 'ACTIVE') {
    throw new ValidationError('Invalid or inactive producer.');
  }
  if (isAgent && producer.parentId !== ctx.agentId) {
    throw new ValidationError('Choose one of your active producers.');
  }
  return requested;
}

/** Campos que só valem para um tipo de pessoa viram `null` no outro (D-101). */
function typeSpecificFields(
  type: PersonType,
  input: {
    birthDate?: string | null;
    tradeName?: string | null;
    stateRegistration?: string | null;
  },
) {
  const birthDate =
    input.birthDate === undefined
      ? undefined
      : input.birthDate
        ? parseDateOnly(input.birthDate)
        : null;
  if (type === 'INDIVIDUAL') {
    return { birthDate, tradeName: null, stateRegistration: null };
  }
  return {
    birthDate: null,
    tradeName: input.tradeName,
    stateRegistration: input.stateRegistration,
  };
}

export async function list(
  ctx: RequestContext,
  query: PaginationQuery & ClientsFilter & { sort: Sort<'createdAt' | 'name'> },
): Promise<Page<ClientListItem>> {
  assertCan(ctx, 'client', 'read');
  const db = getTenantPrisma(ctx);
  const [rows, total] = await repo.listClients(
    db,
    buildPortfolioScope(ctx),
    { q: query.q, type: query.type, status: query.status, producerId: query.producerId },
    query.sort,
    toSkipTake(query),
  );
  return buildPage(rows.map(toListItem), total, query);
}

export async function getById(ctx: RequestContext, id: string): Promise<ClientResponse> {
  assertCan(ctx, 'client', 'read');
  const db = getTenantPrisma(ctx);
  const row = await repo.findClient(db, id, buildPortfolioScope(ctx));
  if (!row) throw new NotFoundError(NOT_FOUND);
  return toResponse(db, row);
}

export async function create(
  ctx: RequestContext,
  input: ClientCreateBody,
): Promise<ClientResponse> {
  assertCan(ctx, 'client', 'create');
  const db = getTenantPrisma(ctx);

  try {
    return await db.$transaction(async (tx) => {
      const producerId = await resolveResponsibleProducer(tx, ctx, input.producerId);
      if (await repo.findByDocument(tx, input.document)) throw new ConflictError(DOCUMENT_TAKEN);

      const { producerId: _requested, birthDate: _birth, ...fields } = input;
      void _requested;
      void _birth;
      const created = await repo.createClient(tx, {
        ...fields,
        ...typeSpecificFields(input.type, input),
        producerId: producerId ?? null,
        createdById: ctx.userId,
      });
      const row = await repo.findClient(tx, created.id, { kind: 'all' });
      if (!row) throw new NotFoundError(NOT_FOUND);
      await audit.record(tx, ctx, {
        action: 'client.create',
        entityType: 'client',
        entityId: row.id,
        after: snapshot(row),
      });
      return toResponse(tx, row);
    });
  } catch (error) {
    if (isUniqueViolation(error)) throw new ConflictError(DOCUMENT_TAKEN);
    throw error;
  }
}

export async function update(
  ctx: RequestContext,
  id: string,
  input: ClientUpdateBody,
): Promise<ClientResponse> {
  assertCan(ctx, 'client', 'update');
  const db = getTenantPrisma(ctx);
  const scope = buildPortfolioScope(ctx);

  return db.$transaction(async (tx) => {
    const before = await repo.findClient(tx, id, scope);
    if (!before) throw new NotFoundError(NOT_FOUND);

    const producerId = await resolveResponsibleProducer(
      tx,
      ctx,
      input.producerId,
      before.producerId,
    );
    const { producerId: _requested, birthDate: _birth, ...fields } = input;
    void _requested;
    void _birth;
    const isIndividual = before.type === 'INDIVIDUAL';
    const data: Prisma.ClientUncheckedUpdateInput = {
      ...fields,
      // undefined mantém o valor atual; campos do outro tipo de pessoa viram null (D-101).
      birthDate: !isIndividual
        ? null
        : input.birthDate === undefined
          ? undefined
          : input.birthDate
            ? parseDateOnly(input.birthDate)
            : null,
      tradeName: isIndividual ? null : input.tradeName,
      stateRegistration: isIndividual ? null : input.stateRegistration,
      ...(producerId !== undefined ? { producerId } : {}),
    };

    await repo.updateClient(tx, id, data);
    const after = await repo.findClient(tx, id, { kind: 'all' });
    if (!after) throw new NotFoundError(NOT_FOUND);
    await audit.record(tx, ctx, {
      action: 'client.update',
      entityType: 'client',
      entityId: id,
      before: snapshot(before),
      after: snapshot(after),
    });
    return toResponse(tx, after);
  });
}

export async function remove(ctx: RequestContext, id: string): Promise<void> {
  assertCan(ctx, 'client', 'delete');
  const db = getTenantPrisma(ctx);

  await db.$transaction(async (tx) => {
    const row = await repo.findClient(tx, id, buildPortfolioScope(ctx));
    if (!row) throw new NotFoundError(NOT_FOUND);
    if (Object.values(row._count).some((count) => count > 0)) throw new ConflictError(HAS_LINKS);

    // O resumo com IA não tem FK (D-85): sai na mesma transação.
    await repo.deleteAiSummary(tx, id);
    await repo.deleteClient(tx, id);
    await audit.record(tx, ctx, {
      action: 'client.delete',
      entityType: 'client',
      entityId: id,
      before: snapshot(row),
    });
  });
}
