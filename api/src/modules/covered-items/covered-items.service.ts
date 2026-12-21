// Itens cobertos (PRD, seção 8.6; D-100). Sem Fastify.
import {
  coveredItemIdentifier,
  parseCoveredItemDetails,
  type CoveredItemCreateBody,
  type CoveredItemResponse,
  type CoveredItemsFilter,
  type CoveredItemUpdateBody,
} from '@brokia/shared';
import type { Prisma } from '../../generated/prisma/client.js';
import { audit } from '../../shared/audit/audit.service.js';
import { assertCan } from '../../shared/auth/assert-can.js';
import { buildPortfolioScope } from '../../shared/auth/portfolio-scope.js';
import type { RequestContext } from '../../shared/context/request-context.js';
import { getTenantPrisma } from '../../shared/db/tenant-prisma.js';
import {
  ConflictError,
  NotFoundError,
  RequestValidationError,
} from '../../shared/errors/domain-errors.js';
import {
  buildPage,
  toSkipTake,
  type Page,
  type PaginationQuery,
  type Sort,
} from '../../shared/http/pagination.js';
import { findClientRef } from '../clients/clients.repository.js';
import * as repo from './covered-items.repository.js';

const NOT_FOUND = 'Item coberto não encontrado.';
const IN_USE = 'Item coberto está em propostas ou apólices; inative-o em vez de excluir.';

function toResponse(row: repo.CoveredItemRow | repo.CoveredItemDetailRow): CoveredItemResponse {
  const base = {
    id: row.id,
    client: row.client,
    type: row.type,
    description: row.description,
    identifier: row.identifier,
    details: (row.details ?? {}) as Record<string, unknown>,
    status: row.status,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
  if (!('proposalItems' in row)) return base;
  return {
    ...base,
    proposals: row.proposalItems.map((item) => item.proposal),
    policies: row.policyItems.map((item) => item.policy),
  };
}

function snapshot(row: repo.CoveredItemRow): Record<string, unknown> {
  return {
    clientId: row.client.id,
    type: row.type,
    description: row.description,
    identifier: row.identifier,
    details: row.details,
    status: row.status,
  };
}

export async function list(
  ctx: RequestContext,
  query: PaginationQuery & CoveredItemsFilter & { sort: Sort<'createdAt' | 'description'> },
): Promise<Page<CoveredItemResponse>> {
  assertCan(ctx, 'coveredItem', 'read');
  const [rows, total] = await repo.listCoveredItems(
    getTenantPrisma(ctx),
    buildPortfolioScope(ctx),
    { clientId: query.clientId, type: query.type, q: query.q, status: query.status },
    query.sort,
    toSkipTake(query),
  );
  return buildPage(rows.map(toResponse), total, query);
}

export async function getById(ctx: RequestContext, id: string): Promise<CoveredItemResponse> {
  assertCan(ctx, 'coveredItem', 'read');
  const row = await repo.findCoveredItem(getTenantPrisma(ctx), id, buildPortfolioScope(ctx));
  if (!row) throw new NotFoundError(NOT_FOUND);
  return toResponse(row);
}

export async function create(
  ctx: RequestContext,
  input: CoveredItemCreateBody,
): Promise<CoveredItemResponse> {
  assertCan(ctx, 'coveredItem', 'create');
  const scope = buildPortfolioScope(ctx);
  return getTenantPrisma(ctx).$transaction(async (tx) => {
    // Cliente fora do tenant ou do escopo de carteira: tratado como inexistente.
    const client = await findClientRef(tx, input.clientId, scope);
    if (!client) throw new NotFoundError('Cliente não encontrado.');

    const created = await repo.createCoveredItem(tx, {
      clientId: client.id,
      type: input.type,
      description: input.description,
      identifier: coveredItemIdentifier(input.type, input.details),
      details: input.details as Prisma.InputJsonValue,
    });
    const row = await repo.findCoveredItem(tx, created.id, { kind: 'all' });
    if (!row) throw new NotFoundError(NOT_FOUND);
    await audit.record(tx, ctx, {
      action: 'covered_item.create',
      entityType: 'covered_item',
      entityId: row.id,
      after: snapshot(row),
    });
    return toResponse(row);
  });
}

export async function update(
  ctx: RequestContext,
  id: string,
  input: CoveredItemUpdateBody,
): Promise<CoveredItemResponse> {
  assertCan(ctx, 'coveredItem', 'update');
  return getTenantPrisma(ctx).$transaction(async (tx) => {
    const before = await repo.findCoveredItem(tx, id, buildPortfolioScope(ctx));
    if (!before) throw new NotFoundError(NOT_FOUND);

    const data: Prisma.CoveredItemUncheckedUpdateInput = {
      description: input.description,
      status: input.status,
    };
    if (input.details !== undefined) {
      // O tipo do item não muda: os detalhes são validados pelo schema dele.
      const parsed = parseCoveredItemDetails(before.type, input.details);
      if (!parsed.success) {
        throw new RequestValidationError(
          parsed.error.issues.map((issue) => ({
            path: ['body', 'details', ...issue.path].join('.'),
            message: issue.message,
          })),
        );
      }
      const details = parsed.data as Record<string, unknown>;
      data.details = details as Prisma.InputJsonValue;
      data.identifier = coveredItemIdentifier(before.type, details);
    }

    await repo.updateCoveredItem(tx, id, data);
    const after = await repo.findCoveredItem(tx, id, { kind: 'all' });
    if (!after) throw new NotFoundError(NOT_FOUND);
    // A edição vale para todas as propostas e apólices do item; o histórico fica na auditoria.
    await audit.record(tx, ctx, {
      action: 'covered_item.update',
      entityType: 'covered_item',
      entityId: id,
      before: snapshot(before),
      after: snapshot(after),
    });
    return toResponse(after);
  });
}

export async function remove(ctx: RequestContext, id: string): Promise<void> {
  assertCan(ctx, 'coveredItem', 'delete');
  await getTenantPrisma(ctx).$transaction(async (tx) => {
    const row = await repo.findCoveredItem(tx, id, buildPortfolioScope(ctx));
    if (!row) throw new NotFoundError(NOT_FOUND);
    if ((await repo.usageCount(tx, id)) > 0) throw new ConflictError(IN_USE);
    await repo.deleteCoveredItem(tx, id);
    await audit.record(tx, ctx, {
      action: 'covered_item.delete',
      entityType: 'covered_item',
      entityId: id,
      before: snapshot(row),
    });
  });
}
