// Opções de seletores montadas a partir dos rótulos de @brokia/shared (fonte única dos enums).
import {
  ASSIGNABLE_ROLES,
  COVERED_ITEM_TYPE_LABELS,
  COVERED_ITEM_TYPES,
  PERSON_TYPE_LABELS,
  PERSON_TYPES,
  RECORD_STATUS_LABELS,
  RECORD_STATUSES,
  ROLE_LABELS,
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
