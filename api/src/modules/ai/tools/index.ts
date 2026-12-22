// Catálogo das tools do chat (PRD, seção 11.3), todas somente leitura. O grafo recebe só as que o
// papel do usuário pode usar (`buildTools` filtra pelas permissões de cada uma).
import type { RequestContext } from '../../../shared/context/request-context.js';
import {
  getCommissionSummary,
  getDashboardMetrics,
  listEndorsements,
  listInstallments,
  listInsurers,
  listLines,
  listRenewals,
  listSplits,
  searchDeals,
} from './business.tools.js';
import {
  getClaim,
  getClient,
  getPolicy,
  getProposal,
  searchClaims,
  searchClients,
  searchPolicies,
  searchProposals,
} from './records.tools.js';
import {
  buildTools,
  isToolAllowed,
  type AiToolDefinition,
  type ToolCallRecord,
} from './registry.js';

export const CHAT_TOOLS: readonly AiToolDefinition[] = [
  searchClients,
  getClient,
  searchPolicies,
  getPolicy,
  searchProposals,
  getProposal,
  searchClaims,
  getClaim,
  listEndorsements,
  listRenewals,
  listInstallments,
  searchDeals,
  getDashboardMetrics,
  getCommissionSummary,
  listSplits,
  listInsurers,
  listLines,
];

const LABELS = new Map(CHAT_TOOLS.map((def) => [def.name, def.label]));

/** Rótulo pt-BR do evento SSE `tool` (nunca o nome interno). */
export function toolLabel(name: string): string {
  return LABELS.get(name) ?? 'Consultando os dados';
}

/** Nomes das tools que o papel do contexto pode usar. */
export function allowedToolNames(ctx: RequestContext): string[] {
  return CHAT_TOOLS.filter((def) => isToolAllowed(ctx, def)).map((def) => def.name);
}

export function buildChatTools(ctx: RequestContext, onCall?: (record: ToolCallRecord) => void) {
  return buildTools(ctx, CHAT_TOOLS, onCall);
}

export type { ToolCallRecord };
