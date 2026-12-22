'use client';

// Filtros de um relatório, montados a partir do catálogo da API (PRD, seção 8.16): datas,
// seletores remotos (seguradora, ramo, produtor, agente, beneficiário) e listas de enums. Os
// padrões (data de referência, mês corrente) são do servidor e aparecem como "filtros aplicados".
import type { ReportFilterDescriptor } from '@brokia/shared';
import { PARTNER_KIND_LABELS } from '@brokia/shared';
import { AsyncSelect, type AsyncOption } from '@/components/forms/async-select';
import { DateInput } from '@/components/forms/date-input';
import {
  loadInsurers,
  loadLines,
  loadPartners,
  partnerOption,
} from '@/components/domain/option-loaders';
import { Field } from '@/components/ui/field';
import { Icon } from '@/components/ui/icon';
import { Select } from '@/components/ui/select';
import { api, type Paginated } from '@/lib/api-client';
import type { PartnerResponse } from '@brokia/shared';

export type ReportFilterValues = Record<string, string>;
export type ReportFilterLabels = Record<string, AsyncOption>;

/** Agentes e produtores (com inativos: repasses antigos continuam consultáveis). */
async function loadAnyPartner(q: string, signal: AbortSignal): Promise<AsyncOption[]> {
  const page = await api<Paginated<PartnerResponse>>('/partners', {
    query: { q: q || undefined, pageSize: 20, sort: 'name:asc' },
    signal,
  });
  return page.data.map((partner) => ({
    ...partnerOption(partner),
    description: PARTNER_KIND_LABELS[partner.kind],
  }));
}

const LOADERS: Partial<
  Record<ReportFilterDescriptor['kind'], (q: string, signal: AbortSignal) => Promise<AsyncOption[]>>
> = {
  insurer: loadInsurers,
  line: loadLines,
  producer: loadPartners('PRODUCER'),
  agent: loadPartners('AGENT'),
  partner: loadAnyPartner,
};

export function ReportFilters({
  filters,
  values,
  labels,
  onChange,
  onClear,
}: {
  filters: ReportFilterDescriptor[];
  values: ReportFilterValues;
  labels: ReportFilterLabels;
  onChange: (key: string, value: string, option?: AsyncOption | null) => void;
  onClear: () => void;
}) {
  const active = Object.values(values).some(Boolean);
  if (filters.length === 0) return null;

  return (
    <section
      aria-label="Filtros do relatório"
      className="rounded-panel border border-forest-900/5 bg-white p-5 shadow-card md:p-6"
    >
      <div className="mb-4 flex items-center justify-between gap-3">
        <h3 className="flex items-center gap-2 text-[10px] font-semibold tracking-widest text-forest-600 uppercase">
          <Icon name="lucide:sliders-horizontal" size={14} />
          Filtros
        </h3>
        {active && (
          <button
            type="button"
            onClick={onClear}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2 text-xs font-medium text-forest-700 transition-colors hover:bg-forest-100 hover:text-forest-950"
          >
            <Icon name="lucide:x" size={14} />
            Limpar filtros
          </button>
        )}
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {filters.map((filter) => {
          const value = values[filter.key] ?? '';
          const loader = LOADERS[filter.kind];
          return (
            <Field key={filter.key} label={filter.label}>
              {filter.kind === 'date' ? (
                <DateInput
                  value={value}
                  onChange={(event) => onChange(filter.key, event.target.value)}
                />
              ) : filter.kind === 'enum' ? (
                <Select
                  value={value}
                  onChange={(event) => onChange(filter.key, event.target.value)}
                  options={[{ value: '', label: 'Todos' }, ...(filter.options ?? [])]}
                  className={value ? 'border-emerald-500/40 bg-emerald-50/40' : undefined}
                />
              ) : loader ? (
                <AsyncSelect
                  value={value}
                  selected={labels[filter.key] ?? null}
                  onChange={(option) => onChange(filter.key, option?.value ?? '', option)}
                  loadOptions={loader}
                  queryKey={['reports', 'filter', filter.kind]}
                  placeholder="Todos"
                />
              ) : null}
            </Field>
          );
        })}
      </div>
    </section>
  );
}
