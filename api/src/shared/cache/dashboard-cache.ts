// Cache do dashboard só por tempo (PRD, seção 8.15; D-95). Chave `dash:<brokerageId>:<escopo>:<period>`
// com TTL `DASHBOARD_CACHE_TTL_SECONDS`. Nenhum serviço invalida: uma mutação aparece no dashboard em
// até um TTL. Redis fora do ar não derruba o dashboard: calcula direto, sem cache.
import { env } from '../../core/config/env.js';
import { createLogger } from '../../core/logger.js';
import type { PortfolioScope } from '../auth/portfolio-scope.js';
import { getRedis } from '../redis/redis.js';

const log = createLogger('api').child({ component: 'dashboard-cache' });

/** `all`, `agent:<id>`, `producer:<id>` ou `none`. */
export function scopeCacheKey(scope: PortfolioScope): string {
  switch (scope.kind) {
    case 'all':
      return 'all';
    case 'agent':
      return `agent:${scope.agentId}`;
    case 'producer':
      return `producer:${scope.producerId}`;
    case 'none':
      return 'none';
  }
}

export function dashboardCacheKey(brokerageId: string, scope: PortfolioScope, period: string) {
  return `dash:${brokerageId}:${scopeCacheKey(scope)}:${period}`;
}

/** Lê do cache ou calcula e grava com o TTL. Falha do Redis só gera log. */
export async function cachedDashboard<T>(key: string, compute: () => Promise<T>): Promise<T> {
  try {
    const hit = await getRedis().get(key);
    if (hit !== null) return JSON.parse(hit) as T;
  } catch (error) {
    log.warn({ err: error, key }, 'falha ao ler o cache do dashboard');
  }
  const value = await compute();
  try {
    await getRedis().set(key, JSON.stringify(value), 'EX', env.DASHBOARD_CACHE_TTL_SECONDS);
  } catch (error) {
    log.warn({ err: error, key }, 'falha ao gravar o cache do dashboard');
  }
  return value;
}
