// Campos de `details` por tipo de item coberto (PRD, seção 8.6; schemas em
// @brokia/shared/covered-item-details). Esta tabela só descreve COMO cada campo aparece; o que é
// obrigatório e o formato vêm do schema compartilhado.
import type { CoveredItemType } from '@brokia/shared';
import type { IconName } from '@/components/ui/icons';
import type { SelectOption } from '@/components/ui/select';
import { formatDateOnly, formatMoney, formatZipCode } from '@/lib/format';
import { maskCpf } from '@/lib/masks';
import {
  OCCUPANCY_OPTIONS,
  optionLabel,
  PROPERTY_TYPE_OPTIONS,
  UF_OPTIONS,
  VEHICLE_USAGE_OPTIONS,
} from '@/lib/options';

export type DetailFieldKind =
  | 'text'
  | 'plate'
  | 'chassis'
  | 'year'
  | 'number'
  | 'date'
  | 'zip'
  | 'uf'
  | 'select'
  | 'money'
  | 'cpf';

export interface DetailField {
  name: string;
  label: string;
  kind: DetailFieldKind;
  required?: boolean;
  options?: SelectOption[];
  hint?: string;
  placeholder?: string;
  /** Ocupa a linha inteira no formulário. */
  wide?: boolean;
}

export const COVERED_ITEM_ICONS: Record<CoveredItemType, IconName> = {
  VEHICLE: 'lucide:car',
  PROPERTY: 'lucide:house',
  TRAVEL: 'lucide:plane',
  LIFE: 'lucide:heart-pulse',
  EQUIPMENT: 'lucide:wrench',
  CARGO: 'lucide:package',
  LIABILITY: 'lucide:scale',
  OTHER: 'lucide:box',
};

export const DETAIL_FIELDS: Record<CoveredItemType, DetailField[]> = {
  VEHICLE: [
    { name: 'plate', label: 'Placa', kind: 'plate', hint: 'Informe a placa ou o chassi.' },
    { name: 'chassis', label: 'Chassi', kind: 'chassis', placeholder: '17 caracteres' },
    { name: 'brand', label: 'Marca', kind: 'text' },
    { name: 'model', label: 'Modelo', kind: 'text' },
    { name: 'manufactureYear', label: 'Ano de fabricação', kind: 'year' },
    { name: 'modelYear', label: 'Ano do modelo', kind: 'year' },
    { name: 'fipeCode', label: 'Código FIPE', kind: 'text', placeholder: '000000-0' },
    { name: 'usage', label: 'Uso', kind: 'select', options: VEHICLE_USAGE_OPTIONS },
  ],
  PROPERTY: [
    { name: 'zipCode', label: 'CEP', kind: 'zip', required: true },
    { name: 'number', label: 'Número', kind: 'text', required: true },
    { name: 'street', label: 'Logradouro', kind: 'text', wide: true },
    { name: 'complement', label: 'Complemento', kind: 'text' },
    { name: 'district', label: 'Bairro', kind: 'text' },
    { name: 'city', label: 'Cidade', kind: 'text' },
    { name: 'state', label: 'UF', kind: 'uf' },
    {
      name: 'propertyType',
      label: 'Tipo de imóvel',
      kind: 'select',
      options: PROPERTY_TYPE_OPTIONS,
    },
    { name: 'occupancy', label: 'Ocupação', kind: 'select', options: OCCUPANCY_OPTIONS },
  ],
  TRAVEL: [
    { name: 'destination', label: 'Destino', kind: 'text', required: true, wide: true },
    { name: 'departureDate', label: 'Ida', kind: 'date' },
    { name: 'returnDate', label: 'Volta', kind: 'date' },
    { name: 'travelersCount', label: 'Viajantes', kind: 'number' },
  ],
  LIFE: [
    { name: 'insuredName', label: 'Nome do segurado', kind: 'text', required: true, wide: true },
    { name: 'insuredDocument', label: 'CPF do segurado', kind: 'cpf', required: true },
    { name: 'birthDate', label: 'Data de nascimento', kind: 'date' },
  ],
  EQUIPMENT: [
    { name: 'description', label: 'Equipamento', kind: 'text', required: true, wide: true },
    { name: 'brand', label: 'Marca', kind: 'text' },
    { name: 'serialNumber', label: 'Número de série', kind: 'text' },
    { name: 'estimatedValue', label: 'Valor estimado', kind: 'money' },
  ],
  CARGO: [
    { name: 'description', label: 'Carga', kind: 'text', required: true, wide: true },
    { name: 'origin', label: 'Origem', kind: 'text' },
    { name: 'destination', label: 'Destino', kind: 'text' },
    { name: 'estimatedValue', label: 'Valor estimado', kind: 'money' },
  ],
  LIABILITY: [
    { name: 'description', label: 'Objeto da cobertura', kind: 'text', required: true, wide: true },
    { name: 'activity', label: 'Atividade', kind: 'text', wide: true },
  ],
  OTHER: [{ name: 'description', label: 'Detalhes', kind: 'text', required: true, wide: true }],
};

/** Valor de `details` formatado para exibição. */
export function formatDetailValue(field: DetailField, value: unknown): string {
  if (value === null || value === undefined || value === '') return '';
  const text = String(value);
  switch (field.kind) {
    case 'zip':
      return formatZipCode(text);
    case 'cpf':
      return maskCpf(text);
    case 'date':
      return formatDateOnly(text);
    case 'money':
      return formatMoney(text);
    case 'select':
      return optionLabel(field.options ?? [], text);
    case 'uf':
      return optionLabel(UF_OPTIONS, text);
    default:
      return text;
  }
}

/** `details` da API em strings para o formulário. */
export function detailsToForm(
  type: CoveredItemType,
  details: Record<string, unknown> | undefined,
): Record<string, string> {
  return Object.fromEntries(
    DETAIL_FIELDS[type].map((field) => {
      const value = details?.[field.name];
      return [field.name, value === null || value === undefined ? '' : String(value)];
    }),
  );
}

/** Campos vazios saem do objeto: a API completa os opcionais depois (D-100). */
export function cleanDetails(details: Record<string, string> | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(details ?? {})) {
    if (typeof value === 'string' && value.trim() !== '') out[key] = value.trim();
  }
  return out;
}
