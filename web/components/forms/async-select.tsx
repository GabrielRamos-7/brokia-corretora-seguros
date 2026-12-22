'use client';

// Seletor com busca remota (PRD, seção 12.5): clientes, produtores, agentes... Combobox ARIA com
// teclado (setas, Enter, Esc), debounce de 300 ms e resultados por TanStack Query. A lista some
// ao clicar fora. Mostra o rótulo do valor atual mesmo antes de qualquer busca (`selected`).
import { useQuery } from '@tanstack/react-query';
import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { cn } from '@/lib/cn';
import { errorMessage } from '@/lib/api-error';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { controlClasses, useFieldControl } from '@/components/ui/field';
import { Icon } from '@/components/ui/icon';

export interface AsyncOption {
  value: string;
  label: string;
  description?: string;
  disabled?: boolean;
}

export interface AsyncSelectProps {
  /** Id selecionado (ou vazio). */
  value: string | null | undefined;
  /** Opção do valor atual (rótulo exibido antes da primeira busca). */
  selected?: AsyncOption | null;
  onChange: (option: AsyncOption | null) => void;
  /** Busca as opções para o texto digitado (vazio = primeiras opções). */
  loadOptions: (query: string, signal: AbortSignal) => Promise<AsyncOption[]>;
  /** Prefixo da chave de cache (ex.: ['partners', 'select', 'PRODUCER']). */
  queryKey: readonly unknown[];
  placeholder?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  clearable?: boolean;
  disabled?: boolean;
  invalid?: boolean;
  id?: string;
  /** Nome acessível quando não há rótulo de campo (ex.: filtro). */
  'aria-label'?: string;
  onBlur?: () => void;
}

export function AsyncSelect({
  value,
  selected,
  onChange,
  loadOptions,
  queryKey,
  placeholder = 'Selecione',
  searchPlaceholder = 'Digite para buscar',
  emptyText = 'Nada encontrado.',
  clearable = true,
  disabled,
  invalid,
  id,
  'aria-label': ariaLabel,
  onBlur,
}: AsyncSelectProps) {
  const field = useFieldControl();
  const isInvalid = invalid ?? field?.invalid ?? false;
  const controlId = id ?? field?.id;
  const listId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [cursor, setCursor] = useState(0);
  const [chosen, setChosen] = useState<AsyncOption | null>(null);
  const debounced = useDebouncedValue(query.trim(), 300);

  const results = useQuery({
    queryKey: [...queryKey, debounced],
    queryFn: ({ signal }) => loadOptions(debounced, signal),
    enabled: open,
    staleTime: 30_000,
  });
  const options = results.data ?? [];

  const current =
    value && chosen?.value === value
      ? chosen
      : value && selected?.value === value
        ? selected
        : null;

  const close = () => {
    setOpen(false);
    setQuery('');
    onBlur?.();
  };

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false);
        setQuery('');
      }
    };
    document.addEventListener('pointerdown', onPointer);
    return () => document.removeEventListener('pointerdown', onPointer);
  }, [open]);

  const choose = (option: AsyncOption | null) => {
    if (option?.disabled) return;
    setChosen(option);
    onChange(option);
    close();
  };

  const openList = () => {
    if (disabled) return;
    setCursor(0);
    setOpen(true);
    requestAnimationFrame(() => inputRef.current?.focus());
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setCursor((c) => Math.min(options.length - 1, c + 1));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setCursor((c) => Math.max(0, c - 1));
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const option = options[cursor];
      if (option) choose(option);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      close();
    } else if (event.key === 'Tab') {
      close();
    }
  };

  const activeId = options[cursor] ? `${listId}-${cursor}` : undefined;

  return (
    <div ref={rootRef} className="relative">
      {open ? (
        <div className="relative">
          <Icon
            name="lucide:search"
            size={18}
            className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-forest-500"
          />
          <input
            ref={inputRef}
            id={controlId}
            role="combobox"
            aria-expanded="true"
            aria-controls={listId}
            aria-activedescendant={activeId}
            aria-autocomplete="list"
            aria-label={ariaLabel}
            aria-invalid={isInvalid || undefined}
            aria-describedby={field?.describedBy}
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setCursor(0);
            }}
            onKeyDown={onKeyDown}
            placeholder={current?.label ?? searchPlaceholder}
            autoComplete="off"
            className={controlClasses(isInvalid, 'h-12 pr-4 pl-11')}
          />
        </div>
      ) : (
        <button
          type="button"
          id={controlId}
          role="combobox"
          aria-expanded="false"
          aria-controls={listId}
          aria-haspopup="listbox"
          aria-label={ariaLabel}
          aria-invalid={isInvalid || undefined}
          aria-describedby={field?.describedBy}
          disabled={disabled}
          onClick={openList}
          onKeyDown={(event) => {
            if (event.key === 'ArrowDown' || event.key === 'Enter' || event.key === ' ') {
              event.preventDefault();
              openList();
            }
          }}
          className={controlClasses(
            isInvalid,
            cn('flex h-12 items-center gap-2 pr-20 pl-4 text-left', !current && 'text-forest-400'),
          )}
        >
          <span className="min-w-0 flex-1 truncate">{current?.label ?? placeholder}</span>
        </button>
      )}

      {!open && (
        <div className="pointer-events-none absolute inset-y-0 right-1.5 flex items-center gap-0.5">
          {clearable && current && !disabled && (
            <button
              type="button"
              aria-label="Limpar seleção"
              onClick={() => choose(null)}
              className="pointer-events-auto flex size-9 items-center justify-center rounded-lg text-forest-500 transition-colors hover:bg-forest-50 hover:text-forest-900"
            >
              <Icon name="lucide:x" size={16} />
            </button>
          )}
          <Icon name="lucide:chevrons-up-down" size={18} className="mr-2.5 text-forest-500" />
        </div>
      )}

      {open && (
        <ul
          id={listId}
          role="listbox"
          className="absolute top-full z-50 mt-2 max-h-72 w-full origin-top animate-pop overflow-y-auto rounded-tile border border-forest-900/5 bg-white p-1.5 shadow-2xl shadow-forest-900/10"
        >
          {results.isPending ? (
            <li className="flex items-center gap-2 px-3 py-3 text-sm text-forest-600">
              <Icon name="lucide:loader-circle" size={16} className="animate-spin" />
              Buscando…
            </li>
          ) : results.isError ? (
            <li className="px-3 py-3 text-sm text-danger-700">{errorMessage(results.error)}</li>
          ) : options.length === 0 ? (
            <li className="px-3 py-3 text-sm text-forest-600">{emptyText}</li>
          ) : (
            options.map((option, index) => {
              const isSelected = option.value === value;
              return (
                <li
                  key={option.value}
                  id={`${listId}-${index}`}
                  role="option"
                  aria-selected={isSelected}
                  aria-disabled={option.disabled || undefined}
                  onPointerEnter={() => setCursor(index)}
                  onPointerDown={(event) => event.preventDefault()}
                  onClick={() => choose(option)}
                  className={cn(
                    'flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 text-sm',
                    index === cursor && 'bg-forest-50',
                    option.disabled && 'cursor-not-allowed opacity-50',
                  )}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-forest-950">{option.label}</span>
                    {option.description && (
                      <span className="block truncate text-xs text-forest-600">
                        {option.description}
                      </span>
                    )}
                  </span>
                  {isSelected && (
                    <Icon name="lucide:check" size={16} className="shrink-0 text-emerald-700" />
                  )}
                </li>
              );
            })
          )}
        </ul>
      )}
    </div>
  );
}
