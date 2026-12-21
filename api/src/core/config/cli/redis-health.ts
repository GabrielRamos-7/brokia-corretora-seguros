// Healthcheck do worker e do scheduler: autentica no Redis e envia PING. Sai 0 (ok) ou 1 (falha).
import { Redis } from 'ioredis';
import { redisOptions } from '../../../shared/redis/redis.js';

const client = new Redis({
  ...redisOptions('client'),
  connectionName: 'brokia:healthcheck',
  lazyConnect: true,
  maxRetriesPerRequest: 0,
  retryStrategy: () => null,
  connectTimeout: 3_000,
});
// Falhas viram exit 1 no catch abaixo; sem este listener o ioredis imprime "Unhandled error event".
client.on('error', () => undefined);

try {
  await client.connect();
  const reply = await client.ping();
  client.disconnect();
  process.exit(reply === 'PONG' ? 0 : 1);
} catch {
  client.disconnect();
  process.exit(1);
}
