'use client';

// Escolha de um item da apólice (exclusão e troca de coberturas no endosso; item do sinistro).
// Cartões em grupo de rádio (DS: borda emerald quando escolhido, como as coberturas), com o tipo,
// a identificação, as coberturas e desde quando o item vale.
import { useId, type ReactNode } from 'react';
import type { PolicyItemResponse } from '@brokia/shared';
import { COVERED_ITEM_ICONS } from '@/components/domain/covered-items/fields';
import { Icon } from '@/components/ui/icon';
import { translateKnownMessage } from '@/lib/api-messages';
import { cn } from '@/lib/cn';
import { formatDateOnly } from '@/lib/format';

export function PolicyItemChoice({
  items,
  value,
  onChange,
  error,
  label,
  hint,
  badge,
}: {
  items: PolicyItemResponse[];
  value: string | null;
  onChange: (id: string) => void;
  error?: string;
  label: string;
  hint?: ReactNode;
  /** Selo extra do item (ex.: "Excluído em ..."). */
  badge?: (item: PolicyItemResponse) => ReactNode;
}) {
  const messageId = useId();
  return (
    <fieldset className="flex flex-col gap-3">
      <legend className="mb-3 text-sm font-medium text-forest-800">{label}</legend>
      {items.length === 0 ? (
        <p className="rounded-2xl border border-warning-200 bg-warning-50 p-4 text-sm text-warning-800">
          A apólice não tem itens disponíveis.
        </p>
      ) : (
        <div
          role="radiogroup"
          aria-label={label}
          aria-describedby={error || hint ? messageId : undefined}
          aria-invalid={!!error}
          className="grid gap-3 sm:grid-cols-2"
        >
          {items.map((item) => {
            const selected = item.id === value;
            return (
              <button
                key={item.id}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => onChange(item.id)}
                className={cn(
                  'flex items-start gap-3 rounded-2xl border p-4 text-left transition-all duration-200 focus-visible:ring-4 focus-visible:ring-emerald-500/15 focus-visible:outline-none',
                  selected
                    ? 'border-emerald-500/40 bg-emerald-50/50'
                    : error
                      ? 'border-danger-200 hover:bg-forest-50'
                      : 'border-forest-900/10 hover:border-emerald-500/30 hover:bg-forest-50',
                )}
              >
                <span
                  className={cn(
                    'flex size-10 shrink-0 items-center justify-center rounded-xl border',
                    selected
                      ? 'border-emerald-500/20 bg-white text-emerald-700'
                      : 'border-forest-900/5 bg-forest-50 text-forest-600',
                  )}
                >
                  <Icon name={COVERED_ITEM_ICONS[item.coveredItem.type]} size={20} />
                </span>
                <span className="flex min-w-0 flex-1 flex-col gap-1">
                  <span className="text-sm font-medium text-forest-950">
                    {item.coveredItem.description}
                  </span>
                  <span className="text-xs text-forest-600">
                    {item.coveredItem.identifier && (
                      <span className="font-mono">{item.coveredItem.identifier} · </span>
                    )}
                    {item.coverages.length}{' '}
                    {item.coverages.length === 1 ? 'cobertura' : 'coberturas'} · desde{' '}
                    <span className="font-mono">{formatDateOnly(item.includedAt)}</span>
                  </span>
                  {badge?.(item)}
                </span>
                <span
                  aria-hidden
                  className={cn(
                    'mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border transition-colors',
                    selected ? 'border-emerald-500 bg-emerald-500' : 'border-forest-900/20',
                  )}
                >
                  {selected && <span className="size-2 rounded-full bg-white" />}
                </span>
              </button>
            );
          })}
        </div>
      )}
      {error ? (
        <p id={messageId} className="flex items-start gap-1.5 text-xs font-medium text-danger-700">
          <Icon name="lucide:circle-alert" size={14} className="mt-px shrink-0" />
          {translateKnownMessage(error)}
        </p>
      ) : (
        hint && (
          <p id={messageId} className="text-xs leading-relaxed text-forest-600">
            {hint}
          </p>
        )
      )}
    </fieldset>
  );
}
