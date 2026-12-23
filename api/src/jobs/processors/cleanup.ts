// Job periódico `maintenance.cleanup` (PRD, seção 10.3; 30 3 * * *): roda em contexto de
// plataforma, sobre todas as corretoras. Tudo é por data e idempotente; arquivo ausente é ignorado.
// - exportações COMPLETED com `expiresAt` vencido: apaga o arquivo e marca EXPIRED;
// - anexos com soft delete há mais de 30 dias: apaga o arquivo (o registro permanece);
// - temporários (uploads e exportações interrompidos) com mais de 24 h;
// - notificações lidas há mais de 90 dias.
import type { Logger } from '../../core/logger.js';
import { basePrisma } from '../../shared/db/base-prisma.js';
import {
  removeAttachment,
  removeReport,
  removeStaleTempFiles,
} from '../../shared/storage/storage.service.js';

const DAY_MS = 86_400_000;
const BATCH = 500;

export const CLEANUP_RULES = {
  deletedAttachmentDays: 30,
  tempFileHours: 24,
  readNotificationDays: 90,
} as const;

export interface CleanupResult {
  exportsExpired: number;
  attachmentFilesRemoved: number;
  tempFilesRemoved: number;
  notificationsDeleted: number;
}

async function expireExports(now: Date): Promise<number> {
  let expired = 0;
  for (;;) {
    // PLATFORM-SCOPE: scheduler — exportações vencidas de todas as corretoras.
    const rows = await basePrisma.reportExport.findMany({
      where: { status: 'COMPLETED', expiresAt: { lt: now } },
      select: { id: true, storageKey: true },
      orderBy: { id: 'asc' },
      take: BATCH,
    });
    if (rows.length === 0) return expired;
    for (const row of rows) {
      if (row.storageKey) await removeReport(row.storageKey);
      // PLATFORM-SCOPE: scheduler — condicional pelo status (rodar de novo não muda nada).
      const { count } = await basePrisma.reportExport.updateMany({
        where: { id: row.id, status: 'COMPLETED' },
        data: { status: 'EXPIRED', storageKey: null },
      });
      expired += count;
    }
    if (rows.length < BATCH) return expired;
  }
}

async function removeDeletedAttachmentFiles(now: Date): Promise<number> {
  const before = new Date(now.getTime() - CLEANUP_RULES.deletedAttachmentDays * DAY_MS);
  let removed = 0;
  let cursor: string | undefined;
  for (;;) {
    // PLATFORM-SCOPE: scheduler — anexos excluídos de todas as corretoras (só o storageKey).
    const rows = await basePrisma.attachment.findMany({
      where: { deletedAt: { lt: before } },
      select: { id: true, storageKey: true },
      orderBy: { id: 'asc' },
      take: BATCH,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    });
    for (const row of rows) {
      await removeAttachment(row.storageKey);
      removed += 1;
    }
    if (rows.length < BATCH) return removed;
    cursor = rows.at(-1)!.id;
  }
}

export async function runMaintenanceCleanup(log: Logger, now = new Date()): Promise<CleanupResult> {
  const exportsExpired = await expireExports(now);
  const attachmentFilesRemoved = await removeDeletedAttachmentFiles(now);
  const tempFilesRemoved = await removeStaleTempFiles(
    CLEANUP_RULES.tempFileHours * 3_600_000,
    now.getTime(),
  );
  // PLATFORM-SCOPE: scheduler — notificações lidas há mais de 90 dias, de todas as corretoras.
  const { count: notificationsDeleted } = await basePrisma.notification.deleteMany({
    where: {
      readAt: { lt: new Date(now.getTime() - CLEANUP_RULES.readNotificationDays * DAY_MS) },
    },
  });
  const result = { exportsExpired, attachmentFilesRemoved, tempFilesRemoved, notificationsDeleted };
  log.info(result, 'limpeza concluída');
  return result;
}

export interface SessionsCleanupResult {
  sessionsDeleted: number;
  verificationsDeleted: number;
}

/**
 * Job periódico `sessions.cleanup` (PRD, seção 10.3; 0 3 * * *): apaga sessões vencidas e
 * verificações expiradas (links de verificação de e-mail e de redefinição de senha). Por data e
 * idempotente: rodar de novo não apaga nada além do que já venceu.
 */
export async function runSessionsCleanup(
  log: Logger,
  now = new Date(),
): Promise<SessionsCleanupResult> {
  // PLATFORM-SCOPE: scheduler — tabelas do Better Auth, sem tenant.
  const { count: sessionsDeleted } = await basePrisma.session.deleteMany({
    where: { expiresAt: { lt: now } },
  });
  // PLATFORM-SCOPE: scheduler — tabelas do Better Auth, sem tenant.
  const { count: verificationsDeleted } = await basePrisma.verification.deleteMany({
    where: { expiresAt: { lt: now } },
  });
  const result = { sessionsDeleted, verificationsDeleted };
  log.info(result, 'sessões e verificações expiradas removidas');
  return result;
}
