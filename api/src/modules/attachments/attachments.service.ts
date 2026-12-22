// Anexos (PRD, seção 8.14). Listar e baixar herdam "ler" do registro dono; enviar herda "editar"
// (sinistro: "abrir / adicionar nota"); excluir é soft delete. O arquivo nunca é servido sem
// validar tenant, soft delete e acesso ao dono. Sem Fastify.
import {
  INLINE_ATTACHMENT_MIME_TYPES,
  type AttachmentListQuery,
  type AttachmentOwnerType,
  type AttachmentResponse,
} from '@brokia/shared';
import type { ReadStream } from 'node:fs';
import { audit } from '../../shared/audit/audit.service.js';
import { assertCan, can } from '../../shared/auth/assert-can.js';
import { buildPortfolioScope } from '../../shared/auth/portfolio-scope.js';
import type { RequestContext } from '../../shared/context/request-context.js';
import { basePrisma } from '../../shared/db/base-prisma.js';
import { getTenantPrisma, type TenantClient } from '../../shared/db/tenant-prisma.js';
import {
  ForbiddenError,
  NotFoundError,
  UnsupportedMediaTypeError,
} from '../../shared/errors/domain-errors.js';
import {
  buildPage,
  toSkipTake,
  type Page,
  type PaginationQuery,
} from '../../shared/http/pagination.js';
import {
  commitAttachment,
  discardTemp,
  openAttachment,
  removeAttachment,
  type TempFile,
} from '../../shared/storage/storage.service.js';
import * as repo from './attachments.repository.js';
import { resolveMimeType, sanitizeFileName } from './file-types.js';

const NOT_FOUND = 'Attachment not found.';

const OWNER_NOT_FOUND: Record<AttachmentOwnerType, string> = {
  CLIENT: 'Client not found.',
  PROPOSAL: 'Proposal not found.',
  POLICY: 'Policy not found.',
  CLAIM: 'Claim not found.',
};

/** Permissão herdada do dono: `read` para listar e baixar, `write` para enviar. */
function assertOwnerPermission(
  ctx: RequestContext,
  ownerType: AttachmentOwnerType,
  mode: 'read' | 'write',
): void {
  switch (ownerType) {
    case 'CLIENT':
      return assertCan(ctx, 'client', mode === 'read' ? 'read' : 'update');
    case 'PROPOSAL':
      return assertCan(ctx, 'proposal', mode === 'read' ? 'read' : 'update');
    case 'POLICY':
      return assertCan(ctx, 'policy', mode === 'read' ? 'read' : 'update');
    case 'CLAIM':
      return assertCan(ctx, 'claim', mode === 'read' ? 'read' : 'add-note');
  }
}

/** Papel com a ação + dono existente no tenant e no escopo (fora dele → 404). */
async function assertOwnerAccess(
  db: TenantClient,
  ctx: RequestContext,
  ownerType: AttachmentOwnerType,
  ownerId: string,
  mode: 'read' | 'write',
): Promise<void> {
  assertOwnerPermission(ctx, ownerType, mode);
  if (!(await repo.ownerExists(db, buildPortfolioScope(ctx), ownerType, ownerId))) {
    throw new NotFoundError(OWNER_NOT_FOUND[ownerType]);
  }
}

function ownerIdOf(row: repo.AttachmentRow): string {
  return row[repo.OWNER_COLUMN[row.ownerType]]!;
}

function toResponse(
  row: repo.AttachmentRow,
  users: ReadonlyMap<string, string>,
): AttachmentResponse {
  return {
    id: row.id,
    ownerType: row.ownerType,
    ownerId: ownerIdOf(row),
    originalName: row.originalName,
    mimeType: row.mimeType,
    sizeBytes: row.sizeBytes,
    sha256: row.sha256,
    uploadedBy: users.has(row.uploadedById)
      ? { id: row.uploadedById, name: users.get(row.uploadedById)! }
      : null,
    createdAt: row.createdAt.toISOString(),
  };
}

async function userNames(rows: repo.AttachmentRow[]): Promise<Map<string, string>> {
  const ids = [...new Set(rows.map((row) => row.uploadedById))];
  const users = await repo.findUsers(basePrisma, ids);
  return new Map(users.map((user) => [user.id, user.name]));
}

/** Anexo visível: existe no tenant, não excluído e com o dono no escopo de quem pede. */
async function loadVisible(db: TenantClient, ctx: RequestContext, id: string) {
  const row = await repo.findAttachment(db, id);
  if (!row) throw new NotFoundError(NOT_FOUND);
  assertOwnerPermission(ctx, row.ownerType, 'read');
  if (!(await repo.ownerExists(db, buildPortfolioScope(ctx), row.ownerType, ownerIdOf(row)))) {
    throw new NotFoundError(NOT_FOUND);
  }
  return row;
}

export async function list(
  ctx: RequestContext,
  query: PaginationQuery & AttachmentListQuery,
): Promise<Page<AttachmentResponse>> {
  const db = getTenantPrisma(ctx);
  await assertOwnerAccess(db, ctx, query.ownerType, query.ownerId, 'read');
  const [rows, total] = await repo.listAttachments(
    db,
    query.ownerType,
    query.ownerId,
    toSkipTake(query),
  );
  const users = await userNames(rows);
  return buildPage(
    rows.map((row) => toResponse(row, users)),
    total,
    query,
  );
}

export interface UploadInput {
  ownerType: AttachmentOwnerType;
  ownerId: string;
  filename: string;
  mimeType: string;
  file: TempFile;
}

/**
 * Valida dono e tipo, move o temporário para o local definitivo e grava o registro. Qualquer
 * falha apaga o arquivo (temporário ou já movido).
 */
export async function upload(ctx: RequestContext, input: UploadInput): Promise<AttachmentResponse> {
  let storageKey: string | null = null;
  try {
    if (!ctx.userId) throw new ForbiddenError();
    const db = getTenantPrisma(ctx);
    await assertOwnerAccess(db, ctx, input.ownerType, input.ownerId, 'write');

    const originalName = sanitizeFileName(input.filename);
    const mimeType = resolveMimeType(originalName, input.mimeType, input.file);
    if (!mimeType) throw new UnsupportedMediaTypeError();

    storageKey = await commitAttachment(input.file, ctx.brokerageId);
    const key = storageKey;
    const row = await db.$transaction(async (tx) => {
      const created = await repo.createAttachment(tx, {
        ownerType: input.ownerType,
        [repo.OWNER_COLUMN[input.ownerType]]: input.ownerId,
        storageKey: key,
        originalName,
        mimeType,
        sizeBytes: input.file.sizeBytes,
        sha256: input.file.sha256,
        uploadedById: ctx.userId!,
      });
      await audit.record(tx, ctx, {
        action: 'attachment.create',
        entityType: 'attachment',
        entityId: created.id,
        after: {
          ownerType: input.ownerType,
          ownerId: input.ownerId,
          originalName,
          mimeType,
          sizeBytes: input.file.sizeBytes,
          sha256: input.file.sha256,
        },
      });
      return created;
    });
    const users = await userNames([row]);
    return toResponse(row, users);
  } catch (error) {
    if (storageKey) await removeAttachment(storageKey).catch(() => undefined);
    else await discardTemp(input.file);
    throw error;
  }
}

export interface DownloadResult {
  stream: ReadStream;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  inline: boolean;
}

export async function download(
  ctx: RequestContext,
  id: string,
  inline: boolean,
): Promise<DownloadResult> {
  const db = getTenantPrisma(ctx);
  const row = await loadVisible(db, ctx, id);
  const stored = await repo.findStorageKey(db, id);
  const stream = stored ? await openAttachment(stored.storageKey) : null;
  if (!stream) throw new NotFoundError('The attachment file is no longer available.');

  await audit.record(db, ctx, {
    action: 'attachment.download',
    entityType: 'attachment',
    entityId: id,
    after: { ownerType: row.ownerType, ownerId: ownerIdOf(row), originalName: row.originalName },
  });
  return {
    stream,
    originalName: row.originalName,
    mimeType: row.mimeType,
    sizeBytes: row.sizeBytes,
    inline: inline && (INLINE_ATTACHMENT_MIME_TYPES as readonly string[]).includes(row.mimeType),
  };
}

/** Soft delete: owner, admin e manager excluem qualquer anexo; os demais só os que enviaram. */
export async function remove(ctx: RequestContext, id: string): Promise<void> {
  await getTenantPrisma(ctx).$transaction(async (tx) => {
    const row = await loadVisible(tx, ctx, id);
    const isUploader = ctx.userId !== null && row.uploadedById === ctx.userId;
    if (
      !can(ctx, 'attachment', 'delete-any') &&
      !(isUploader && can(ctx, 'attachment', 'delete'))
    ) {
      throw new ForbiddenError('You can only delete the attachments you uploaded.');
    }
    if (!(await repo.softDelete(tx, id, ctx.userId))) throw new NotFoundError(NOT_FOUND);
    // O arquivo físico é apagado pelo job maintenance.cleanup 30 dias depois.
    await audit.record(tx, ctx, {
      action: 'attachment.delete',
      entityType: 'attachment',
      entityId: id,
      before: { ownerType: row.ownerType, ownerId: ownerIdOf(row), originalName: row.originalName },
    });
  });
}
