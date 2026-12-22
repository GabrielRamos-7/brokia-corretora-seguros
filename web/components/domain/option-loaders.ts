// Buscas remotas dos seletores (AsyncSelect). Só cadastros ativos aparecem para escolha
// (PRD, seção 8.4: inativos não entram em registros novos); a API decide o que cada papel vê.
import type {
  ClientListItem,
  CoveredItemResponse,
  InsurerResponse,
  LineResponse,
  MemberResponse,
  PartnerKind,
  PartnerResponse,
  PolicyListItem,
  PolicyStatus,
} from '@brokia/shared';
import { COVERED_ITEM_TYPE_LABELS, ROLE_LABELS } from '@brokia/shared';
import type { AsyncOption } from '@/components/forms/async-select';
import { api, type Paginated } from '@/lib/api-client';
import { formatPercent, formatPersonDocument, formatTerm } from '@/lib/format';

const PAGE_SIZE = 20;

export function partnerOption(
  partner: Pick<PartnerResponse, 'id' | 'name'> & {
    parent?: PartnerResponse['parent'];
    commissionSharePercent?: string;
  },
): AsyncOption {
  const parts: string[] = [];
  if (partner.parent) parts.push(`Agente: ${partner.parent.name}`);
  if (partner.commissionSharePercent !== undefined) {
    parts.push(`Repasse ${partner.commissionSharePercent.replace('.', ',')}%`);
  }
  return { value: partner.id, label: partner.name, description: parts.join(' · ') || undefined };
}

/**
 * Agentes ou produtores ativos. `withoutUser` marca como indisponíveis os que já têm login (menos
 * o do próprio `exceptUserId`, ao trocar o papel de quem já está vinculado).
 */
export function loadPartners(
  kind: PartnerKind,
  opts: { withoutUser?: boolean; exceptUserId?: string } = {},
) {
  return async (q: string, signal: AbortSignal): Promise<AsyncOption[]> => {
    const page = await api<Paginated<PartnerResponse>>('/partners', {
      query: { kind, status: 'ACTIVE', q: q || undefined, pageSize: PAGE_SIZE, sort: 'name:asc' },
      signal,
    });
    return page.data.map((partner) => {
      const option = partnerOption(partner);
      if (opts.withoutUser && partner.user && partner.user.id !== opts.exceptUserId) {
        return {
          ...option,
          description: `Já vinculado a ${partner.user.name}`,
          disabled: true,
        };
      }
      return option;
    });
  };
}

export async function loadClients(q: string, signal: AbortSignal): Promise<AsyncOption[]> {
  const page = await api<Paginated<ClientListItem>>('/clients', {
    query: { status: 'ACTIVE', q: q || undefined, pageSize: PAGE_SIZE, sort: 'name:asc' },
    signal,
  });
  return page.data.map((client) => ({
    value: client.id,
    label: client.name,
    description: formatPersonDocument(client.document, client.type),
  }));
}

/** Membros com o papel informado (para vincular login a um agente ou produtor). */
export function loadMembers(role: 'agent' | 'producer') {
  return async (q: string, signal: AbortSignal): Promise<AsyncOption[]> => {
    const page = await api<Paginated<MemberResponse>>('/members', {
      query: { role, q: q || undefined, pageSize: PAGE_SIZE },
      signal,
    });
    return page.data.map((member) => ({
      value: member.userId,
      label: member.name,
      description: member.partnerId
        ? `${member.email} · já vinculado a outro cadastro`
        : `${member.email} · ${ROLE_LABELS[member.role]}`,
      disabled: !!member.partnerId,
    }));
  };
}

export function insurerOption(
  insurer: Pick<InsurerResponse, 'id' | 'name'> & {
    defaultCommissionRatePercent?: string | null;
  },
): AsyncOption {
  return {
    value: insurer.id,
    label: insurer.name,
    description: insurer.defaultCommissionRatePercent
      ? `Comissão padrão ${formatPercent(insurer.defaultCommissionRatePercent)}`
      : insurer.defaultCommissionRatePercent === null
        ? 'Sem comissão padrão'
        : undefined,
  };
}

export async function loadInsurers(q: string, signal: AbortSignal): Promise<AsyncOption[]> {
  const page = await api<Paginated<InsurerResponse>>('/insurers', {
    query: { status: 'ACTIVE', q: q || undefined, pageSize: PAGE_SIZE, sort: 'name:asc' },
    signal,
  });
  return page.data.map(insurerOption);
}

export function lineOption(
  line: Pick<LineResponse, 'id' | 'code' | 'name'> & { iofRatePercent?: string },
): AsyncOption {
  return {
    value: line.id,
    label: line.name,
    description: [line.code, line.iofRatePercent && `IOF ${formatPercent(line.iofRatePercent)}`]
      .filter(Boolean)
      .join(' · '),
  };
}

export async function loadLines(q: string, signal: AbortSignal): Promise<AsyncOption[]> {
  const page = await api<Paginated<LineResponse>>('/lines', {
    query: { status: 'ACTIVE', q: q || undefined, pageSize: PAGE_SIZE, sort: 'name:asc' },
    signal,
  });
  return page.data.map(lineOption);
}

/** Itens cobertos ativos do cliente; os de `exclude` (já na proposta) aparecem indisponíveis. */
export function loadCoveredItems(
  clientId: string,
  exclude: readonly string[] = [],
  takenLabel = 'Já está na proposta',
) {
  return async (q: string, signal: AbortSignal): Promise<AsyncOption[]> => {
    const page = await api<Paginated<CoveredItemResponse>>('/covered-items', {
      query: {
        clientId,
        status: 'ACTIVE',
        q: q || undefined,
        pageSize: PAGE_SIZE,
        sort: 'description:asc',
      },
      signal,
    });
    return page.data.map((item) => {
      const taken = exclude.includes(item.id);
      return {
        value: item.id,
        label: item.description,
        description: taken
          ? takenLabel
          : [COVERED_ITEM_TYPE_LABELS[item.type], item.identifier].filter(Boolean).join(' · '),
        disabled: taken,
      };
    });
  };
}

/** Todos os membros da corretora (responsável por uma renovação). */
export async function loadAssignees(q: string, signal: AbortSignal): Promise<AsyncOption[]> {
  const page = await api<Paginated<MemberResponse>>('/members', {
    query: { q: q || undefined, pageSize: PAGE_SIZE },
    signal,
  });
  return page.data.map((member) => ({
    value: member.userId,
    label: member.name,
    description: `${ROLE_LABELS[member.role]} · ${member.email}`,
  }));
}

export function policyOption(
  policy: Pick<PolicyListItem, 'id' | 'policyNumber' | 'startDate' | 'endDate'> & {
    client: { name: string };
  },
): AsyncOption {
  return {
    value: policy.id,
    label: `${policy.policyNumber} · ${policy.client.name}`,
    description: formatTerm(policy.startDate, policy.endDate),
  };
}

/**
 * Apólices da carteira por número ou cliente. `statuses` limita a escolha (endosso só em vigente);
 * as demais aparecem indisponíveis com o motivo.
 */
export function loadPolicies(statuses?: readonly PolicyStatus[], unavailable = 'Indisponível') {
  return async (q: string, signal: AbortSignal): Promise<AsyncOption[]> => {
    const page = await api<Paginated<PolicyListItem>>('/policies', {
      query: {
        q: q || undefined,
        status: statuses?.length === 1 ? statuses[0] : undefined,
        pageSize: PAGE_SIZE,
        sort: 'endDate:desc',
      },
      signal,
    });
    return page.data.map((policy) => {
      const option = policyOption(policy);
      return statuses && !statuses.includes(policy.status)
        ? { ...option, description: `${option.description} · ${unavailable}`, disabled: true }
        : option;
    });
  };
}
