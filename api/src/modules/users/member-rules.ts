// Quem gerencia quem (PRD, seção 8.2). Regras puras, usadas por membros e convites.
import type { AssignableRole, TenantRole } from '@brokia/shared';
import type { RequestContext } from '../../shared/context/request-context.js';
import { ForbiddenError, ValidationError } from '../../shared/errors/domain-errors.js';

/** Papéis que o admin pode convidar, alterar e remover. */
const ADMIN_MANAGEABLE: readonly TenantRole[] = ['manager', 'staff', 'agent', 'producer'];

/** O papel do contexto pode atribuir `role` (convite ou alteração)? */
export function canAssignRole(actorRole: RequestContext['role'], role: AssignableRole): boolean {
  if (actorRole === 'system' || actorRole === 'owner') return true;
  if (actorRole === 'admin') return ADMIN_MANAGEABLE.includes(role);
  return false;
}

/** O papel do contexto pode alterar ou remover um membro com `targetRole`? */
export function canManageMember(actorRole: RequestContext['role'], targetRole: string): boolean {
  if (targetRole === 'owner') return false; // dono só muda por transferência
  if (actorRole === 'system' || actorRole === 'owner') return true;
  if (actorRole === 'admin') return ADMIN_MANAGEABLE.includes(targetRole as TenantRole);
  return false;
}

export function assertCanAssignRole(ctx: RequestContext, role: AssignableRole): void {
  if (!canAssignRole(ctx.role, role)) {
    throw new ForbiddenError('Seu papel não permite atribuir este papel.');
  }
}

/**
 * Valida o par papel × vínculo: `agent` exige `agentId`, `producer` exige `producerId`, e os ids
 * só valem para o papel correspondente.
 */
export function assertPortfolioLink(input: {
  role: AssignableRole;
  agentId?: string | null;
  producerId?: string | null;
}): void {
  if (input.role === 'agent' && !input.agentId) {
    throw new ValidationError('Informe o agente vinculado a este usuário.');
  }
  if (input.role === 'producer' && !input.producerId) {
    throw new ValidationError('Informe o produtor vinculado a este usuário.');
  }
  if (input.role !== 'agent' && input.agentId) {
    throw new ValidationError('O agente só pode ser informado para o papel Agente.');
  }
  if (input.role !== 'producer' && input.producerId) {
    throw new ValidationError('O produtor só pode ser informado para o papel Produtor.');
  }
}
