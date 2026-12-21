// Catálogo de coberturas de cada ramo (PRD, seção 8.4). Sem Fastify.
import type {
  CoverageCreateBody,
  CoverageResponse,
  CoveragesFilter,
  CoverageUpdateBody,
} from '@brokia/shared';
import { audit } from '../../shared/audit/audit.service.js';
import { assertCan } from '../../shared/auth/assert-can.js';
import type { RequestContext } from '../../shared/context/request-context.js';
import { isUniqueViolation } from '../../shared/db/prisma-errors.js';
import { getTenantPrisma, type TenantClient } from '../../shared/db/tenant-prisma.js';
import {
  ConflictError,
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
import * as repo from './coverages.repository.js';

const NOT_FOUND = 'Coverage not found.';
const CODE_TAKEN = 'A coverage with this code already exists in this line.';
const IN_USE = 'Record in use; deactivate it instead of deleting.';

function toResponse(row: repo.CoverageRow): CoverageResponse {
  const { lineId: _lineId, ...rest } = row;
  void _lineId;
  return {
    ...rest,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function snapshot(row: repo.CoverageRow): Record<string, unknown> {
  const { line, ...rest } = row;
  return { ...rest, lineCode: line.code };
}

/** Um ramo tem uma única cobertura básica ativa: a que todo item de proposta do ramo inclui. */
async function assertSingleBasic(db: TenantClient, lineId: string, excludeId?: string) {
  const basic = await repo.findBasic(db, lineId, excludeId);
  if (basic) {
    throw new ValidationError(
      `The line already has the basic coverage "${basic.name}". Unmark it before marking another.`,
    );
  }
}

export async function list(
  ctx: RequestContext,
  query: PaginationQuery & CoveragesFilter & { sort: Sort<'name' | 'code' | 'createdAt'> },
): Promise<Page<CoverageResponse>> {
  assertCan(ctx, 'insurer', 'read');
  const [rows, total] = await repo.listCoverages(
    getTenantPrisma(ctx),
    { lineId: query.lineId, q: query.q, status: query.status },
    query.sort,
    toSkipTake(query),
  );
  return buildPage(rows.map(toResponse), total, query);
}

export async function getById(ctx: RequestContext, id: string): Promise<CoverageResponse> {
  assertCan(ctx, 'insurer', 'read');
  const row = await repo.findCoverage(getTenantPrisma(ctx), id);
  if (!row) throw new NotFoundError(NOT_FOUND);
  return toResponse(row);
}

export async function create(
  ctx: RequestContext,
  input: CoverageCreateBody,
): Promise<CoverageResponse> {
  assertCan(ctx, 'insurer', 'create');
  try {
    return await getTenantPrisma(ctx).$transaction(async (tx) => {
      if (!(await repo.findLine(tx, input.lineId))) throw new ValidationError('Invalid line.');
      if (await repo.findByCode(tx, input.lineId, input.code)) throw new ConflictError(CODE_TAKEN);
      if (input.isBasic) await assertSingleBasic(tx, input.lineId);

      const row = await repo.createCoverage(tx, { ...input, isBasic: input.isBasic ?? false });
      await audit.record(tx, ctx, {
        action: 'coverage.create',
        entityType: 'coverage',
        entityId: row.id,
        after: snapshot(row),
      });
      return toResponse(row);
    });
  } catch (error) {
    if (isUniqueViolation(error)) throw new ConflictError(CODE_TAKEN);
    throw error;
  }
}

export async function update(
  ctx: RequestContext,
  id: string,
  input: CoverageUpdateBody,
): Promise<CoverageResponse> {
  assertCan(ctx, 'insurer', 'update');
  try {
    return await getTenantPrisma(ctx).$transaction(async (tx) => {
      const before = await repo.findCoverage(tx, id);
      if (!before) throw new NotFoundError(NOT_FOUND);
      if (input.code && (await repo.findByCode(tx, before.lineId, input.code, id))) {
        throw new ConflictError(CODE_TAKEN);
      }
      const willBeBasic = input.isBasic ?? before.isBasic;
      const willBeActive = (input.status ?? before.status) === 'ACTIVE';
      if (willBeBasic && willBeActive && (!before.isBasic || before.status !== 'ACTIVE')) {
        await assertSingleBasic(tx, before.lineId, id);
      }

      const after = await repo.updateCoverage(tx, id, input);
      await audit.record(tx, ctx, {
        action: 'coverage.update',
        entityType: 'coverage',
        entityId: id,
        before: snapshot(before),
        after: snapshot(after),
      });
      return toResponse(after);
    });
  } catch (error) {
    if (isUniqueViolation(error)) throw new ConflictError(CODE_TAKEN);
    throw error;
  }
}

export async function remove(ctx: RequestContext, id: string): Promise<void> {
  assertCan(ctx, 'insurer', 'delete');
  await getTenantPrisma(ctx).$transaction(async (tx) => {
    const row = await repo.findCoverage(tx, id);
    if (!row) throw new NotFoundError(NOT_FOUND);
    if ((await repo.usageCount(tx, id)) > 0) throw new ConflictError(IN_USE);
    await repo.deleteCoverage(tx, id);
    await audit.record(tx, ctx, {
      action: 'coverage.delete',
      entityType: 'coverage',
      entityId: id,
      before: snapshot(row),
    });
  });
}
