// Entrada da API: sobe o Fastify e encerra de forma graciosa em SIGTERM/SIGINT.
import { env } from './core/config/env.js';
import { buildApp } from './core/app.js';

// Tempo máximo para concluir requisições em andamento antes de forçar a saída.
const SHUTDOWN_TIMEOUT_MS = 25_000;

const app = await buildApp();

let shuttingDown = false;
async function shutdown(signal: NodeJS.Signals): Promise<void> {
  if (shuttingDown) return;
  shuttingDown = true;
  app.log.info({ signal }, 'encerrando a API');
  const timer = setTimeout(() => {
    app.log.error('encerramento excedeu o tempo limite; saindo à força');
    process.exit(1);
  }, SHUTDOWN_TIMEOUT_MS);
  timer.unref();
  try {
    await app.close();
    process.exit(0);
  } catch (error) {
    app.log.error({ err: error }, 'falha no encerramento');
    process.exit(1);
  }
}

process.once('SIGTERM', (signal) => void shutdown(signal));
process.once('SIGINT', (signal) => void shutdown(signal));

try {
  await app.listen({ host: env.HOST, port: env.PORT });
} catch (error) {
  app.log.fatal({ err: error }, 'falha ao iniciar a API');
  process.exit(1);
}
