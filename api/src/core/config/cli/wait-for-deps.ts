// Aguarda PostgreSQL e Redis aceitarem conexões TCP (timeout de 120 s) antes de subir o processo.
// Sai com 0 quando os dois respondem e com 1 no timeout, para o Swarm reiniciar o container.
import net from 'node:net';
import { env } from '../env.js';

const TIMEOUT_MS = 120_000;
const RETRY_MS = 2_000;
const CONNECT_TIMEOUT_MS = 3_000;

interface Target {
  name: string;
  host: string;
  port: number;
}

function canConnect({ host, port }: Target): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = net.createConnection({ host, port });
    const finish = (ok: boolean) => {
      socket.destroy();
      resolve(ok);
    };
    socket.setTimeout(CONNECT_TIMEOUT_MS, () => finish(false));
    socket.once('connect', () => finish(true));
    socket.once('error', () => finish(false));
  });
}

async function waitFor(target: Target, deadline: number): Promise<boolean> {
  while (Date.now() < deadline) {
    if (await canConnect(target)) {
      console.log(`[wait-for-deps] ${target.name} disponível em ${target.host}:${target.port}`);
      return true;
    }
    await new Promise((r) => setTimeout(r, RETRY_MS));
  }
  console.error(
    `[wait-for-deps] ${target.name} indisponível em ${target.host}:${target.port} após 120 s`,
  );
  return false;
}

const database = new URL(env.DATABASE_URL);
const targets: Target[] = [
  { name: 'PostgreSQL', host: database.hostname, port: Number(database.port || 5432) },
  { name: 'Redis', host: env.REDIS_HOST, port: env.REDIS_PORT },
];

const deadline = Date.now() + TIMEOUT_MS;
const results = await Promise.all(targets.map((t) => waitFor(t, deadline)));
process.exit(results.every(Boolean) ? 0 : 1);
