// Ramos (PRD, seção 8.4). Sem Fastify.
import type {
  LineCreateBody,
  LineDetailResponse,
  LineResponse,
  LinesFilter,
  LineUpdateBody,
} from '@brokia/shared';
import { audit } from '../../shared/audit/audit.service.js';
import { assertCan } from '../../shared/auth/assert-can.js';
import type { RequestContext } from '../../shared/context/request-context.js';
import { isUniqueViolation } from '../../shared/db/prisma-errors.js';
import { getTenantPrisma, type TenantClient } from '../../shared/db/tenant-prisma.js';
import { ConflictError, NotFoundError } from '../../shared/errors/domain-errors.js';
import {
  buildPage,
  toSkipTake,
  type Page,
  type PaginationQuery,
  type Sort,
} from '../../shared/http/pagination.js';
import { toApi } from '../../shared/money/money.js';
import * as repo from './lines.repository.js';

const NOT_FOUND = 'Line not found.';
const CODE_TAKEN = 'A line with this code already exists in this brokerage.';
const NAME_TAKEN = 'A line with this name already exists in this brokerage.';
const IN_USE = 'Record in use; deactivate it instead of deleting.';

function toResponse(row: repo.LineRow): LineResponse {
  const { _count, iofRatePercent, ...rest } = row;
  return {
    ...rest,
    iofRatePercent: toApi(iofRatePercent),
    coveragesCount: _count.coverages,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function snapshot(row: repo.LineRow): Record<string, unknown> {
  const { _count: _ignored, ...rest } = row;
  void _ignored;
  return rest;
}

async function assertUnique(
  db: TenantClient,
  input: { code?: string; name?: string },
  excludeId?: string,
) {
  const duplicate = await repo.findDuplicate(db, input, excludeId);
  if (!duplicate) return;
  if (input.code && duplicate.code === input.code) throw new ConflictError(CODE_TAKEN);
  throw new ConflictError(NAME_TAKEN);
}

async function rethrowUnique(
  error: unknown,
  db: TenantClient,
  input: { code?: string; name?: string },
  excludeId?: string,
): Promise<never> {
  if (isUniqueViolation(error)) {
    await assertUnique(db, input, excludeId);
    throw new ConflictError(CODE_TAKEN);
  }
  throw error;
}

export async function list(
  ctx: RequestContext,
  query: PaginationQuery & LinesFilter & { sort: Sort<'name' | 'code' | 'createdAt'> },
): Promise<Page<LineResponse>> {
  assertCan(ctx, 'insurer', 'read');
  const [rows, total] = await repo.listLines(
    getTenantPrisma(ctx),
    { q: query.q, status: query.status },
    query.sort,
    toSkipTake(query),
  );
  return buildPage(rows.map(toResponse), total, query);
}

export async function getById(ctx: RequestContext, id: string): Promise<LineDetailResponse> {
  assertCan(ctx, 'insurer', 'read');
  const row = await repo.findLineWithCoverages(getTenantPrisma(ctx), id);
  if (!row) throw new NotFoundError(NOT_FOUND);
  const { coverages, ...line } = row;
  return {
    ...toResponse(line),
    coverages: coverages.map((c) => ({
      ...c,
      createdAt: c.createdAt.toISOString(),
      updatedAt: c.updatedAt.toISOString(),
    })),
  };
}

export async function create(ctx: RequestContext, input: LineCreateBody): Promise<LineResponse> {
  assertCan(ctx, 'insurer', 'create');
  const db = getTenantPrisma(ctx);
  try {
    return await db.$transaction(async (tx) => {
      await assertUnique(tx, input);
      const row = await repo.createLine(tx, input);
      await audit.record(tx, ctx, {
        action: 'line.create',
        entityType: 'line',
        entityId: row.id,
        after: snapshot(row),
      });
      return toResponse(row);
    });
  } catch (error) {
    return rethrowUnique(error, db, input);
  }
}

export async function update(
  ctx: RequestContext,
  id: string,
  input: LineUpdateBody,
): Promise<LineResponse> {
  assertCan(ctx, 'insurer', 'update');
  const db = getTenantPrisma(ctx);
  try {
    return await db.$transaction(async (tx) => {
      const before = await repo.findLine(tx, id);
      if (!before) throw new NotFoundError(NOT_FOUND);
      await assertUnique(tx, { code: input.code, name: input.name }, id);
      const after = await repo.updateLine(tx, id, input);
      await audit.record(tx, ctx, {
        action: 'line.update',
        entityType: 'line',
        entityId: id,
        before: snapshot(before),
        after: snapshot(after),
      });
      return toResponse(after);
    });
  } catch (error) {
    return rethrowUnique(error, db, { code: input.code, name: input.name }, id);
  }
}

export async function remove(ctx: RequestContext, id: string): Promise<void> {
  assertCan(ctx, 'insurer', 'delete');
  await getTenantPrisma(ctx).$transaction(async (tx) => {
    const row = await repo.findLine(tx, id);
    if (!row) throw new NotFoundError(NOT_FOUND);
    // Ramo sem propostas, apólices e negociações não tem coberturas contratadas.
    if ((await repo.usageCount(tx, id)) > 0) throw new ConflictError(IN_USE);
    await repo.deleteLine(tx, id);
    await audit.record(tx, ctx, {
      action: 'line.delete',
      entityType: 'line',
      entityId: id,
      before: { ...snapshot(row), coveragesCount: row._count.coverages },
    });
  });
}
