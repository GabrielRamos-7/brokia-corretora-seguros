// Imprime a DATABASE_URL final (montada de POSTGRES_* e *_FILE quando ausente).
// Uso no entrypoint: DATABASE_URL="$(node /app/dist/core/config/cli/print-database-url.js)"
// para que a CLI do Prisma (migrate deploy) use a mesma configuração da aplicação.
import { env } from '../env.js';

process.stdout.write(env.DATABASE_URL);
