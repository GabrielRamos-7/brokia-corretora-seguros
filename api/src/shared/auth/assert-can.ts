// Autorização por papel na camada de serviço (PRD, seções 2.3 e 5.4.1, camada 4).
// Usa a matriz única de @brokia/shared. Escopo de carteira e regras de registro ficam no serviço.
import { roleCan, type Action, type Resource } from '@brokia/shared';
import type { RequestContext } from '../context/request-context.js';
import { ForbiddenError } from '../errors/domain-errors.js';

/** O contexto tem a ação no recurso? Jobs de sistema ('system') podem tudo no próprio tenant. */
export function can<R extends Resource>(
  ctx: RequestContext,
  resource: R,
  action: Action<R>,
): boolean {
  if (ctx.role === 'system') return true;
  return roleCan(ctx.role, resource, action);
}

/** Lança 403 FORBIDDEN quando o papel não tem a ação. Todo serviço começa por aqui. */
export function assertCan<R extends Resource>(
  ctx: RequestContext,
  resource: R,
  action: Action<R>,
): void {
  if (!can(ctx, resource, action)) throw new ForbiddenError();
}
