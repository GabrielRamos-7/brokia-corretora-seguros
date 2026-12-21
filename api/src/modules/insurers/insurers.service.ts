// Seguradoras (PRD, seção 8.4). Sem Fastify.
import type {
  InsurerCreateBody,
  InsurerResponse,
  InsurersFilter,
  InsurerUpdateBody,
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
import * as repo from './insurers.repository.js';

const NOT_FOUND = 'Insurer not found.';
const NAME_TAKEN = 'An insurer with this name already exists in this brokerage.';
const CNPJ_TAKEN = 'An insurer with this CNPJ already exists in this brokerage.';
export const IN_USE = 'Record in use; deactivate it instead of deleting.';

function toResponse(row: repo.InsurerRow): InsurerResponse {
  return {
    ...row,
    defaultCommissionRatePercent:
      row.defaultCommissionRatePercent === null ? null : toApi(row.defaultCommissionRatePercent),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

async function assertUnique(
  db: TenantClient,
  input: { name?: string; cnpj?: string | null },
  excludeId?: string,
) {
  const duplicate = await repo.findDuplicate(db, input, excludeId);
  if (!duplicate) return;
  if (input.cnpj && duplicate.cnpj === input.cnpj) throw new ConflictError(CNPJ_TAKEN);
  throw new ConflictError(NAME_TAKEN);
}

/** P2002 na corrida entre a checagem e o insert: descobre qual campo repetiu. */
async function rethrowUnique(
  error: unknown,
  db: TenantClient,
  input: { name?: string; cnpj?: string | null },
  excludeId?: string,
): Promise<never> {
  if (isUniqueViolation(error)) {
    await assertUnique(db, input, excludeId);
    throw new ConflictError(NAME_TAKEN);
  }
  throw error;
}

export async function list(
  ctx: RequestContext,
  query: PaginationQuery & InsurersFilter & { sort: Sort<'createdAt' | 'name'> },
): Promise<Page<InsurerResponse>> {
  assertCan(ctx, 'insurer', 'read');
  const [rows, total] = await repo.listInsurers(
    getTenantPrisma(ctx),
    { q: query.q, status: query.status },
    query.sort,
    toSkipTake(query),
  );
  return buildPage(rows.map(toResponse), total, query);
}

export async function getById(ctx: RequestContext, id: string): Promise<InsurerResponse> {
  assertCan(ctx, 'insurer', 'read');
  const row = await repo.findInsurer(getTenantPrisma(ctx), id);
  if (!row) throw new NotFoundError(NOT_FOUND);
  return toResponse(row);
}

export async function create(
  ctx: RequestContext,
  input: InsurerCreateBody,
): Promise<InsurerResponse> {
  assertCan(ctx, 'insurer', 'create');
  const db = getTenantPrisma(ctx);
  try {
    return await db.$transaction(async (tx) => {
      await assertUnique(tx, input);
      const row = await repo.createInsurer(tx, input);
      await audit.record(tx, ctx, {
        action: 'insurer.create',
        entityType: 'insurer',
        entityId: row.id,
        after: { ...row },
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
  input: InsurerUpdateBody,
): Promise<InsurerResponse> {
  assertCan(ctx, 'insurer', 'update');
  const db = getTenantPrisma(ctx);
  try {
    return await db.$transaction(async (tx) => {
      const before = await repo.findInsurer(tx, id);
      if (!before) throw new NotFoundError(NOT_FOUND);
      await assertUnique(tx, { name: input.name, cnpj: input.cnpj }, id);
      const after = await repo.updateInsurer(tx, id, input);
      await audit.record(tx, ctx, {
        action: 'insurer.update',
        entityType: 'insurer',
        entityId: id,
        before: { ...before },
        after: { ...after },
      });
      return toResponse(after);
    });
  } catch (error) {
    return rethrowUnique(error, db, { name: input.name, cnpj: input.cnpj }, id);
  }
}

export async function remove(ctx: RequestContext, id: string): Promise<void> {
  assertCan(ctx, 'insurer', 'delete');
  await getTenantPrisma(ctx).$transaction(async (tx) => {
    const row = await repo.findInsurer(tx, id);
    if (!row) throw new NotFoundError(NOT_FOUND);
    if ((await repo.usageCount(tx, id)) > 0) throw new ConflictError(IN_USE);
    await repo.deleteInsurer(tx, id);
    await audit.record(tx, ctx, {
      action: 'insurer.delete',
      entityType: 'insurer',
      entityId: id,
      before: { ...row },
    });
  });
}
