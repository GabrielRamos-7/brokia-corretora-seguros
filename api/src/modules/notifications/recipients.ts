// Destinatários das notificações dos jobs (PRD, seções 8.11 e 10.3): gestores da corretora e os
// usuários vinculados a parceiros. Member e User não têm tenant: o acesso usa o cliente base e
// SEMPRE filtra pelo brokerageId do contexto.
import { basePrisma } from '../../shared/db/base-prisma.js';
import type { TenantClient } from '../../shared/db/tenant-prisma.js';

const MANAGER_ROLES = ['owner', 'admin', 'manager'];

/** Usuários com papel owner, admin ou manager na corretora. */
export async function managerUserIds(brokerageId: string): Promise<string[]> {
  // PLATFORM-SCOPE: Member filtrado pelo brokerageId do contexto do job
  const rows = await basePrisma.member.findMany({
    where: { brokerageId, role: { in: MANAGER_ROLES } },
    select: { userId: true },
  });
  return rows.map((row) => row.userId);
}

/** Dos usuários informados, os que ainda fazem parte da corretora. */
export async function memberUserIds(
  brokerageId: string,
  userIds: readonly string[],
): Promise<Set<string>> {
  if (userIds.length === 0) return new Set();
  // PLATFORM-SCOPE: Member filtrado pelo brokerageId do contexto do job
  const rows = await basePrisma.member.findMany({
    where: { brokerageId, userId: { in: [...new Set(userIds)] } },
    select: { userId: true },
  });
  return new Set(rows.map((row) => row.userId));
}

/** Usuário vinculado a cada parceiro (agente ou produtor), quando houver. */
export async function partnerUserIds(
  db: TenantClient,
  partnerIds: readonly (string | null)[],
): Promise<Map<string, string>> {
  const ids = [...new Set(partnerIds.filter((id): id is string => !!id))];
  if (ids.length === 0) return new Map();
  const rows = await db.partner.findMany({
    where: { id: { in: ids }, userId: { not: null } },
    select: { id: true, userId: true },
  });
  return new Map(rows.map((row) => [row.id, row.userId!]));
}
