'use client';

// Escolha de coberturas do ramo com importância segurada (obrigatória), franquia e prêmio
// (opcionais): item da proposta e endossos de inclusão de item e de troca de coberturas. Só
// desenha e repassa as mudanças; quem guarda o estado e valida é quem usa.
import type { ReactNode } from 'react';
import { MoneyInput } from '@/components/forms/money-input';
import { Badge } from '@/components/ui/badge';
import { Field } from '@/components/ui/field';
import { Icon } from '@/components/ui/icon';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/cn';

export interface CoverageDraft {
  insuredAmount: string;
  deductibleAmount: string;
  premiumAmount: string;
}

export const EMPTY_COVERAGE: CoverageDraft = {
  insuredAmount: '',
  deductibleAmount: '',
  premiumAmount: '',
};

export interface CoverageOption {
  coverageId: string;
  code: string;
  name: string;
  isBasic: boolean;
  /** Cobertura inativa no ramo (só aparece quando já estava escolhida). */
  inactive?: boolean;
}

export interface CoveragePickerProps {
  legend: ReactNode;
  catalog: CoverageOption[];
  selection: Record<string, CoverageDraft>;
  /** Erros por `${coverageId}.${campo}` e o geral em `coverages`. */
  errors: Record<string, string | undefined>;
  loading?: boolean;
  onToggle: (coverageId: string, checked: boolean) => void;
  onAmount: (coverageId: string, field: keyof CoverageDraft, value: string) => void;
  /** Selo extra da cobertura (ex.: "Atual" na troca de coberturas). */
  badge?: (coverage: CoverageOption) => ReactNode;
}

export function CoveragePicker({
  legend,
  catalog,
  selection,
  errors,
  loading,
  onToggle,
  onAmount,
  badge,
}: CoveragePickerProps) {
  return (
    <fieldset className="flex flex-col gap-3">
      <legend className="mb-3 text-sm font-medium text-forest-800">{legend}</legend>
      {errors.coverages && (
        <p className="flex items-start gap-1.5 text-xs font-medium text-danger-700">
          <Icon name="lucide:circle-alert" size={14} className="mt-px shrink-0" />
          {errors.coverages}
        </p>
      )}
      {loading ? (
        Array.from({ length: 3 }, (_, i) => <Skeleton key={i} className="h-16" />)
      ) : catalog.length === 0 ? (
        <p className="rounded-2xl border border-warning-200 bg-warning-50 p-4 text-sm text-warning-800">
          Este ramo não tem coberturas ativas. Cadastre-as em Ramos antes de montar o item.
        </p>
      ) : (
        catalog.map((coverage) => {
          const draft = selection[coverage.coverageId];
          const checked = !!draft;
          return (
            <div
              key={coverage.coverageId}
              className={cn(
                'rounded-2xl border transition-colors duration-200',
                checked ? 'border-emerald-500/30 bg-emerald-50/40' : 'border-forest-900/10',
              )}
            >
              <label className="flex cursor-pointer items-center gap-3 px-4 py-3">
                <span className="relative flex size-5 shrink-0 items-center justify-center">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={(event) => onToggle(coverage.coverageId, event.target.checked)}
                    className="peer size-5 cursor-pointer appearance-none rounded-md border border-forest-900/20 bg-white transition-all checked:border-emerald-500 checked:bg-emerald-500 focus-visible:ring-4 focus-visible:ring-emerald-500/15 focus-visible:outline-none"
                  />
                  <Icon
                    name="lucide:check"
                    size={14}
                    className="pointer-events-none absolute text-forest-950 opacity-0 peer-checked:opacity-100"
                  />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm text-forest-950">{coverage.name}</span>
                  <span className="font-mono text-[11px] text-forest-600">{coverage.code}</span>
                </span>
                {badge?.(coverage)}
                {coverage.isBasic && <Badge tone="emerald">Básica</Badge>}
                {coverage.inactive && <Badge tone="warning">Inativa</Badge>}
              </label>
              {checked && (
                <div className="grid gap-4 border-t border-forest-900/5 px-4 py-4 sm:grid-cols-2">
                  <Field
                    label="Importância segurada"
                    error={errors[`${coverage.coverageId}.insuredAmount`]}
                    className="sm:col-span-2"
                  >
                    <MoneyInput
                      value={draft.insuredAmount}
                      onValueChange={(v) => onAmount(coverage.coverageId, 'insuredAmount', v)}
                    />
                  </Field>
                  <Field
                    label="Franquia"
                    optional
                    error={errors[`${coverage.coverageId}.deductibleAmount`]}
                  >
                    <MoneyInput
                      value={draft.deductibleAmount}
                      onValueChange={(v) => onAmount(coverage.coverageId, 'deductibleAmount', v)}
                    />
                  </Field>
                  <Field
                    label="Prêmio da cobertura"
                    optional
                    error={errors[`${coverage.coverageId}.premiumAmount`]}
                  >
                    <MoneyInput
                      value={draft.premiumAmount}
                      onValueChange={(v) => onAmount(coverage.coverageId, 'premiumAmount', v)}
                    />
                  </Field>
                </div>
              )}
            </div>
          );
        })
      )}
    </fieldset>
  );
}
