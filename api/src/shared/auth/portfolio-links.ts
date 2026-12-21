// Vínculo de carteira do usuário em uma corretora: no máximo um Partner ativo por usuário
// (@@unique([brokerageId, userId])). O kind do parceiro define se ele é agente ou produtor.
import type { BasePrisma } from '../db/base-prisma.js';
import type { Prisma } from '../../generated/prisma/client.js';

type Db = BasePrisma | Prisma.TransactionClient;

export interface PortfolioLinks {
  agentId: string | null;
  producerId: string | null;
}

export async function findPortfolioLinks(
  db: Db,
  brokerageId: string,
  userId: string,
): Promise<PortfolioLinks> {
  // PLATFORM-SCOPE: filtro explícito por brokerageId e userId
  const partner = await db.partner.findFirst({
    where: { brokerageId, userId, status: 'ACTIVE' },
    select: { id: true, kind: true },
  });
  return {
    agentId: partner?.kind === 'AGENT' ? partner.id : null,
    producerId: partner?.kind === 'PRODUCER' ? partner.id : null,
  };
}
