'use client';

// Barra de busca e filtros das listas (PRD, seção 12.5), sincronizada com a query string por
// `useListParams`. A busca espera 350 ms de pausa na digitação antes de ir para a URL (e à API).
import { useEffect, useState, type ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { Icon } from '@/components/ui/icon';
import { Input } from '@/components/ui/input';
import { Select, type SelectOption } from '@/components/ui/select';

const DEBOUNCE_MS = 350;

export interface FilterDef {
  name: string;
  label: string;
  /** "Todos" (valor vazio) é acrescentado no topo. */
  options: SelectOption[];
  allLabel?: string;
  value: string;
  onChange: (value: string) => void;
}

export interface FilterBarProps {
  /** Sem `onSearch`, a barra mostra só os filtros (recurso sem busca textual na API). */
  search?: string;
  onSearch?: (value: string) => void;
  searchPlaceholder?: string;
  filters?: FilterDef[];
  hasActiveFilters?: boolean;
  onClear?: () => void;
  /** Conteúdo extra à direita (contagem, alternância de visão...). */
  trailing?: ReactNode;
  /** Controle extra no lugar da busca (ex.: seletor remoto de beneficiário). */
  leading?: ReactNode;
  className?: string;
}

export function FilterBar({
  search = '',
  onSearch,
  searchPlaceholder,
  filters = [],
  hasActiveFilters,
  onClear,
  trailing,
  leading,
  className,
}: FilterBarProps) {
  // Rascunho local enquanto a pessoa digita; some quando a URL alcança o texto.
  const [draft, setDraft] = useState<string | null>(null);
  if (draft !== null && draft === search) setDraft(null);
  const text = draft ?? search;

  useEffect(() => {
    if (draft === null || !onSearch) return;
    const timer = setTimeout(() => onSearch(draft), DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [draft, onSearch]);

  return (
    <div
      role="search"
      className={cn(
        'mb-6 flex flex-col gap-3 rounded-panel border border-forest-900/5 bg-white p-3 shadow-card md:flex-row md:flex-wrap md:items-center md:p-4',
        className,
      )}
    >
      {onSearch && (
        <div className="min-w-0 flex-1 md:min-w-64">
          <Input
            icon="lucide:search"
            type="search"
            value={text}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && draft !== null) onSearch(draft);
            }}
            placeholder={searchPlaceholder}
            aria-label={searchPlaceholder}
            trailing={
              text ? (
                <button
                  type="button"
                  aria-label="Limpar busca"
                  onClick={() => {
                    setDraft(null);
                    onSearch('');
                  }}
                  className="flex size-9 items-center justify-center rounded-lg text-forest-500 transition-colors hover:bg-forest-50 hover:text-forest-900"
                >
                  <Icon name="lucide:x" size={16} />
                </button>
              ) : undefined
            }
          />
        </div>
      )}
      {leading && <div className="min-w-0 flex-1 md:min-w-64">{leading}</div>}
      {filters.length > 0 && (
        <div className="grid grid-cols-2 gap-3 sm:flex sm:flex-wrap">
          {filters.map((filter) => (
            <div key={filter.name} className="min-w-0 sm:w-44">
              <Select
                aria-label={filter.label}
                value={filter.value}
                onChange={(event) => filter.onChange(event.target.value)}
                options={[{ value: '', label: filter.allLabel ?? filter.label }, ...filter.options]}
                className={cn(filter.value && 'border-emerald-500/40 bg-emerald-50/40')}
              />
            </div>
          ))}
        </div>
      )}
      {(hasActiveFilters && onClear) || trailing ? (
        <div className="flex items-center justify-between gap-3 md:ml-auto">
          {hasActiveFilters && onClear && (
            <button
              type="button"
              onClick={() => {
                setDraft(null);
                onClear();
              }}
              className="inline-flex h-10 items-center gap-2 rounded-xl px-3 text-sm font-medium text-forest-700 transition-colors hover:bg-forest-100 hover:text-forest-950"
            >
              <Icon name="lucide:x" size={16} />
              Limpar filtros
            </button>
          )}
          {trailing}
        </div>
      ) : null}
    </div>
  );
}
