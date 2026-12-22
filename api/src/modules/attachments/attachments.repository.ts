// Queries de anexos (PRD, seção 8.14). O tenant é aplicado pela extensão; o acesso ao registro
// dono (escopo de carteira) é conferido pelo serviço antes de qualquer consulta aqui.
import type { AttachmentOwnerType } from '@brokia/shared';
import type { Prisma } from '../../generated/prisma/client.js';
import type { PortfolioScope } from '../../shared/auth/portfolio-scope.js';
import type { BasePrisma } from '../../shared/db/base-prisma.js';
import type { TenantClient } from '../../shared/db/tenant-prisma.js';
import { clientScopeWhere } from '../clients/clients.repository.js';
import { policyScopeWhere } from '../policies/policies.repository.js';
import { visibleProposalWhere } from '../proposals/proposals.repository.js';

/** Coluna do dono para cada tipo (CHECK `attachments_single_owner` no banco). */
export const OWNER_COLUMN = {
  CLIENT: 'clientId',
  PROPOSAL: 'proposalId',
  POLICY: 'policyId',
  CLAIM: 'claimId',
} as const satisfies Record<AttachmentOwnerType, keyof Prisma.AttachmentWhereInput>;

export function ownerWhere(ownerType: AttachmentOwnerType, ownerId: string) {
  return { ownerType, [OWNER_COLUMN[ownerType]]: ownerId } as Prisma.AttachmentWhereInput;
}

/** O registro dono existe no tenant e está no escopo de carteira? */
export async function ownerExists(
  db: TenantClient,
  scope: PortfolioScope,
  ownerType: AttachmentOwnerType,
  ownerId: string,
): Promise<boolean> {
  const found = await (async () => {
    switch (ownerType) {
      case 'CLIENT':
        return db.client.findFirst({
          where: { AND: [{ id: ownerId }, clientScopeWhere(scope)] },
          select: { id: true },
        });
      case 'PROPOSAL':
        return db.proposal.findFirst({
          where: { AND: [{ id: ownerId }, visibleProposalWhere(scope)] },
          select: { id: true },
        });
      case 'POLICY':
        return db.policy.findFirst({
          where: { AND: [{ id: ownerId }, policyScopeWhere(scope)] },
          select: { id: true },
        });
      case 'CLAIM':
        // Sinistro: mesmo escopo da apólice relacionada (PRD, seção 5.4.4).
        return db.claim.findFirst({
          where: { id: ownerId, policy: policyScopeWhere(scope) },
          select: { id: true },
        });
    }
  })();
  return found !== null;
}

export const attachmentSelect = {
  id: true,
  ownerType: true,
  clientId: true,
  proposalId: true,
  policyId: true,
  claimId: true,
  originalName: true,
  mimeType: true,
  sizeBytes: true,
  sha256: true,
  uploadedById: true,
  createdAt: true,
} as const satisfies Prisma.AttachmentSelect;

export type AttachmentRow = Prisma.AttachmentGetPayload<{ select: typeof attachmentSelect }>;

export function listAttachments(
  db: TenantClient,
  ownerType: AttachmentOwnerType,
  ownerId: string,
  page: { skip: number; take: number },
) {
  const where: Prisma.AttachmentWhereInput = { ...ownerWhere(ownerType, ownerId), deletedAt: null };
  return Promise.all([
    db.attachment.findMany({
      where,
      select: attachmentSelect,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      ...page,
    }),
    db.attachment.count({ where }),
  ]);
}

export function findAttachment(db: TenantClient, id: string) {
  return db.attachment.findFirst({
    where: { id, deletedAt: null },
    select: attachmentSelect,
  });
}

/** Só o download usa o `storageKey` (nunca serializado). */
export function findStorageKey(db: TenantClient, id: string) {
  return db.attachment.findFirst({
    where: { id, deletedAt: null },
    select: { storageKey: true },
  });
}

export function createAttachment(
  db: TenantClient,
  data: Omit<Prisma.AttachmentUncheckedCreateInput, 'brokerageId'>,
) {
  return db.attachment.create({
    data: data as Prisma.AttachmentUncheckedCreateInput,
    select: attachmentSelect,
  });
}

/** Soft delete; `false` se outra requisição já excluiu. */
export async function softDelete(db: TenantClient, id: string, userId: string | null) {
  const { count } = await db.attachment.updateMany({
    where: { id, deletedAt: null },
    data: { deletedAt: new Date(), deletedById: userId },
  });
  return count === 1;
}

/** Nome de quem enviou. PLATFORM-SCOPE: só ids vindos de anexos do tenant. */
export function findUsers(db: BasePrisma, userIds: readonly string[]) {
  if (userIds.length === 0) return Promise.resolve([]);
  return db.user.findMany({
    where: { id: { in: [...userIds] } },
    select: { id: true, name: true },
  });
}
