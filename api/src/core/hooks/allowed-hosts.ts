// Validação do header Host contra ALLOWED_HOSTS (PRD, seção 13.3) → 400 INVALID_HOST.
// Entradas iniciadas por "." valem para subdomínios (".brokia.digital" aceita "app.brokia.digital").
import type { FastifyInstance } from 'fastify';
import { env } from '../config/env.js';
import { InvalidHostError } from '../../shared/errors/domain-errors.js';

/** Extrai o hostname do header Host, sem porta, em minúsculas. Aceita IPv6 entre colchetes. */
export function hostnameFromHeader(host: string | undefined): string | null {
  if (!host) return null;
  const value = host.trim().toLowerCase();
  if (value.startsWith('[')) {
    const end = value.indexOf(']');
    return end > 0 ? value.slice(1, end) : null;
  }
  const hostname = value.split(':')[0];
  return hostname ? hostname : null;
}

export function isAllowedHost(hostname: string, allowed: readonly string[]): boolean {
  return allowed.some((entry) =>
    entry.startsWith('.')
      ? hostname.endsWith(entry) && hostname.length > entry.length
      : hostname === entry,
  );
}

export function registerAllowedHosts(app: FastifyInstance): void {
  app.addHook('onRequest', async (request) => {
    const hostname = hostnameFromHeader(request.headers.host);
    if (!hostname || !isAllowedHost(hostname, env.ALLOWED_HOSTS)) {
      request.log.warn({ host: request.headers.host }, 'host não permitido');
      throw new InvalidHostError();
    }
  });
}
