// Conexões ioredis (cliente, pub, sub). Toda conexão passa por aqui para usar a mesma configuração.
import { Redis, type RedisOptions } from 'ioredis';
import { env } from '../../core/config/env.js';

export type RedisRole = 'client' | 'pub' | 'sub' | 'bullmq';

const connections = new Set<Redis>();

export function redisOptions(role: RedisRole): RedisOptions {
  return {
    host: env.REDIS_HOST,
    port: env.REDIS_PORT,
    password: env.REDIS_PASSWORD,
    connectionName: `brokia:${role}`,
    // BullMQ exige maxRetriesPerRequest = null nas conexões bloqueantes.
    maxRetriesPerRequest: role === 'bullmq' ? null : 3,
    enableReadyCheck: true,
    lazyConnect: false,
  };
}

/** Cria uma conexão nova e a registra para encerramento gracioso. */
export function createRedisConnection(role: RedisRole): Redis {
  const connection = new Redis(redisOptions(role));
  connections.add(connection);
  connection.on('end', () => connections.delete(connection));
  return connection;
}

let client: Redis | undefined;

/** Cliente compartilhado para comandos comuns (cache, rate limit). */
export function getRedis(): Redis {
  client ??= createRedisConnection('client');
  return client;
}

export async function closeRedisConnections(): Promise<void> {
  await Promise.allSettled([...connections].map((c) => c.quit()));
  connections.clear();
  client = undefined;
}
