// Configuração da CLI do Prisma (ferramenta, fora do runtime da aplicação).
// Única exceção documentada à regra "process.env só em env.ts" (PRD, seção 18, D-07).
import path from 'node:path';
import { defineConfig, env } from 'prisma/config';

// Em desenvolvimento, carrega o .env da raiz com o recurso nativo do Node (sem dotenv).
// Em produção, DATABASE_URL é exportada pelo entrypoint a partir do módulo de configuração.
try {
  process.loadEnvFile(path.resolve(import.meta.dirname, '../.env'));
} catch {
  // arquivo ausente em produção: ignorado
}

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations', seed: 'tsx --conditions=development prisma/seed.ts' },
  datasource: { url: env('DATABASE_URL') },
});
