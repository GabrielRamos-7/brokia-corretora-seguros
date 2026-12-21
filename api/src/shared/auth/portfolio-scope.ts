// Escopo de carteira (PRD, seção 5.4.4). Cada repositório traduz o escopo em `where`.
// Registro fora do escopo é tratado como inexistente (404), nunca 403.
import type { RequestContext } from '../context/request-context.js';

export type PortfolioScope =
  | { kind: 'all' }
  | { kind: 'agent'; agentId: string }
  | { kind: 'producer'; producerId: string }
  | { kind: 'none' }; // agent/producer sem vínculo → nada visível

const FULL_ACCESS_ROLES: ReadonlySet<RequestContext['role']> = new Set([
  'owner',
  'admin',
  'manager',
  'staff',
  'system',
]);

export function buildPortfolioScope(ctx: RequestContext): PortfolioScope {
  if (FULL_ACCESS_ROLES.has(ctx.role)) return { kind: 'all' };
  if (ctx.role === 'agent') {
    return ctx.agentId ? { kind: 'agent', agentId: ctx.agentId } : { kind: 'none' };
  }
  if (ctx.role === 'producer') {
    return ctx.producerId ? { kind: 'producer', producerId: ctx.producerId } : { kind: 'none' };
  }
  return { kind: 'none' };
}

/** `where` que nunca encontra nada (escopo 'none'). */
export const NONE_WHERE = { id: '00000000-0000-0000-0000-000000000000' } as const;
