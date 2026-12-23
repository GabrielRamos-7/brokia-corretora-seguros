// Opções dos filtros da área do superadmin (rótulos de @brokia/shared).
import {
  ADMIN_ENTITIES,
  ADMIN_ENTITY_LABELS,
  BROKERAGE_STATUSES,
  BROKERAGE_STATUS_LABELS,
  PLANS,
  PLATFORM_ROLES,
  PLATFORM_ROLE_LABELS,
  type AdminEntity,
} from '@brokia/shared';
import type { SelectOption } from '@/components/ui/select';
import {
  CLAIM_STATUS_OPTIONS,
  COMMISSION_STATUS_OPTIONS,
  DEAL_STATUS_OPTIONS,
  ENDORSEMENT_STATUS_OPTIONS,
  POLICY_STATUS_OPTIONS,
  PROPOSAL_STATUS_OPTIONS,
  RECORD_STATUS_OPTIONS,
  RENEWAL_STATUS_OPTIONS,
} from '@/lib/options';

export const BROKERAGE_STATUS_OPTIONS: SelectOption[] = BROKERAGE_STATUSES.map((value) => ({
  value,
  label: BROKERAGE_STATUS_LABELS[value],
}));

export const PLAN_OPTIONS: SelectOption[] = PLANS.map((plan) => ({
  value: plan.code,
  label: plan.name,
}));

export const PLATFORM_ROLE_OPTIONS: SelectOption[] = PLATFORM_ROLES.map((value) => ({
  value,
  label: PLATFORM_ROLE_LABELS[value],
}));

export const BANNED_OPTIONS: SelectOption[] = [
  { value: 'true', label: 'Bloqueados' },
  { value: 'false', label: 'Sem bloqueio' },
];

export const ENTITY_OPTIONS: SelectOption[] = ADMIN_ENTITIES.map((value) => ({
  value,
  label: ADMIN_ENTITY_LABELS[value],
}));

/** Status aceitos pela API em cada entidade (inválido → 400). */
export const ENTITY_STATUS_OPTIONS: Record<AdminEntity, SelectOption[]> = {
  clients: RECORD_STATUS_OPTIONS,
  proposals: PROPOSAL_STATUS_OPTIONS,
  policies: POLICY_STATUS_OPTIONS,
  endorsements: ENDORSEMENT_STATUS_OPTIONS,
  claims: CLAIM_STATUS_OPTIONS,
  renewals: RENEWAL_STATUS_OPTIONS,
  commissions: COMMISSION_STATUS_OPTIONS,
  deals: DEAL_STATUS_OPTIONS,
  agents: RECORD_STATUS_OPTIONS,
  producers: RECORD_STATUS_OPTIONS,
  insurers: RECORD_STATUS_OPTIONS,
};
