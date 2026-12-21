import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../../generated/prisma/client.js';
import { env } from '../../core/config/env.js';

const adapter = new PrismaPg({ connectionString: env.DATABASE_URL, max: env.DATABASE_POOL_MAX });

// PLATFORM-SCOPE: cliente base, sem tenant. Uso restrito (PRD, seção 5.4.1): Better Auth,
// onboarding, aceite de convite, superadmin, seed e jobs de sistema que listam corretoras.
// Todo uso fora deste arquivo DEVE ter o comentário `// PLATFORM-SCOPE: <motivo>`.
// Só avisos: erros chegam ao error handler (ou ao processor do job) e vão para o log JSON do pino.
export const basePrisma = new PrismaClient({ adapter, log: ['warn'] });

export type BasePrisma = typeof basePrisma;
