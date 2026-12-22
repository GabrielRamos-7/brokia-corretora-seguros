// Opções de seletores montadas a partir dos rótulos de @brokia/shared (fonte única dos enums).
import {
  ASSIGNABLE_ROLES,
  CLAIM_STATUS_LABELS,
  CLAIM_STATUSES,
  COMMISSION_KIND_LABELS,
  COMMISSION_KINDS,
  COMMISSION_STATUS_LABELS,
  COMMISSION_STATUSES,
  ENDORSEMENT_STATUS_LABELS,
  ENDORSEMENT_STATUSES,
  ENDORSEMENT_TYPE_LABELS,
  ENDORSEMENT_TYPES,
  COVERED_ITEM_TYPE_LABELS,
  COVERED_ITEM_TYPES,
  DEAL_ACTIVITY_TYPE_LABELS,
  DEAL_ACTIVITY_TYPES,
  DEAL_STATUS_LABELS,
  STAGE_KINDS,
  INSTALLMENT_STATUS_LABELS,
  INSTALLMENT_STATUSES,
  PAYMENT_METHOD_LABELS,
  PAYMENT_METHODS,
  PARTNER_KIND_LABELS,
  PARTNER_KINDS,
  PERSON_TYPE_LABELS,
  PERSON_TYPES,
  POLICY_STATUS_LABELS,
  POLICY_STATUSES,
  PROPOSAL_STATUS_LABELS,
  PROPOSAL_STATUSES,
  RECORD_STATUS_LABELS,
  RECORD_STATUSES,
  RENEWAL_STATUS_LABELS,
  RENEWAL_STATUSES,
  ROLE_LABELS,
  SPLIT_STATUS_LABELS,
  SPLIT_STATUSES,
  TENANT_ROLES,
  UF_CODES,
} from '@brokia/shared';
import type { SelectOption } from '@/components/ui/select';

export const PERSON_TYPE_OPTIONS: SelectOption[] = PERSON_TYPES.map((value) => ({
  value,
  label: PERSON_TYPE_LABELS[value],
}));

export const RECORD_STATUS_OPTIONS: SelectOption[] = RECORD_STATUSES.map((value) => ({
  value,
  label: RECORD_STATUS_LABELS[value],
}));

export const UF_OPTIONS: SelectOption[] = UF_CODES.map((value) => ({ value, label: value }));

export const COVERED_ITEM_TYPE_OPTIONS: SelectOption[] = COVERED_ITEM_TYPES.map((value) => ({
  value,
  label: COVERED_ITEM_TYPE_LABELS[value],
}));

export const ROLE_OPTIONS: SelectOption[] = TENANT_ROLES.map((value) => ({
  value,
  label: ROLE_LABELS[value],
}));

export const ASSIGNABLE_ROLE_OPTIONS: SelectOption[] = ASSIGNABLE_ROLES.map((value) => ({
  value,
  label: ROLE_LABELS[value],
}));

export const PROPOSAL_STATUS_OPTIONS: SelectOption[] = PROPOSAL_STATUSES.map((value) => ({
  value,
  label: PROPOSAL_STATUS_LABELS[value],
}));

export const POLICY_STATUS_OPTIONS: SelectOption[] = POLICY_STATUSES.map((value) => ({
  value,
  label: POLICY_STATUS_LABELS[value],
}));

export const INSTALLMENT_STATUS_OPTIONS: SelectOption[] = INSTALLMENT_STATUSES.map((value) => ({
  value,
  label: INSTALLMENT_STATUS_LABELS[value],
}));

export const PAYMENT_METHOD_OPTIONS: SelectOption[] = PAYMENT_METHODS.map((value) => ({
  value,
  label: PAYMENT_METHOD_LABELS[value],
}));

export const ENDORSEMENT_STATUS_OPTIONS: SelectOption[] = ENDORSEMENT_STATUSES.map((value) => ({
  value,
  label: ENDORSEMENT_STATUS_LABELS[value],
}));

export const ENDORSEMENT_TYPE_OPTIONS: SelectOption[] = ENDORSEMENT_TYPES.map((value) => ({
  value,
  label: ENDORSEMENT_TYPE_LABELS[value],
}));

export const CLAIM_STATUS_OPTIONS: SelectOption[] = CLAIM_STATUSES.map((value) => ({
  value,
  label: CLAIM_STATUS_LABELS[value],
}));

export const RENEWAL_STATUS_OPTIONS: SelectOption[] = RENEWAL_STATUSES.map((value) => ({
  value,
  label: RENEWAL_STATUS_LABELS[value],
}));

export const COMMISSION_STATUS_OPTIONS: SelectOption[] = COMMISSION_STATUSES.map((value) => ({
  value,
  label: COMMISSION_STATUS_LABELS[value],
}));

export const COMMISSION_KIND_OPTIONS: SelectOption[] = COMMISSION_KINDS.map((value) => ({
  value,
  label: COMMISSION_KIND_LABELS[value],
}));

export const SPLIT_STATUS_OPTIONS: SelectOption[] = SPLIT_STATUSES.map((value) => ({
  value,
  label: SPLIT_STATUS_LABELS[value],
}));

export const DEAL_STATUS_OPTIONS: SelectOption[] = STAGE_KINDS.map((value) => ({
  value,
  label: DEAL_STATUS_LABELS[value],
}));

export const DEAL_ACTIVITY_TYPE_OPTIONS: SelectOption[] = DEAL_ACTIVITY_TYPES.map((value) => ({
  value,
  label: DEAL_ACTIVITY_TYPE_LABELS[value],
}));

export const PARTNER_KIND_OPTIONS: SelectOption[] = PARTNER_KINDS.map((value) => ({
  value,
  label: PARTNER_KIND_LABELS[value],
}));

/** Quantidade de parcelas aceita pelos contratos (1 a 12). */
export const INSTALLMENTS_COUNT_OPTIONS: SelectOption[] = Array.from({ length: 12 }, (_, i) => ({
  value: String(i + 1),
  label: i === 0 ? 'À vista (1x)' : `${i + 1}x`,
}));

export const VEHICLE_USAGE_OPTIONS: SelectOption[] = [
  { value: 'PERSONAL', label: 'Particular' },
  { value: 'COMMERCIAL', label: 'Comercial' },
  { value: 'APP_DRIVER', label: 'Motorista de aplicativo' },
];

export const PROPERTY_TYPE_OPTIONS: SelectOption[] = [
  { value: 'HOUSE', label: 'Casa' },
  { value: 'APARTMENT', label: 'Apartamento' },
  { value: 'COMMERCIAL', label: 'Comercial' },
  { value: 'WAREHOUSE', label: 'Galpão' },
];

export const OCCUPANCY_OPTIONS: SelectOption[] = [
  { value: 'OWNER', label: 'Proprietário' },
  { value: 'TENANT', label: 'Inquilino' },
];

/** Rótulo de uma opção pelo valor (ou o próprio valor). */
export function optionLabel(options: SelectOption[], value: unknown): string {
  if (typeof value !== 'string' || !value) return '';
  return options.find((option) => option.value === value)?.label ?? value;
}
