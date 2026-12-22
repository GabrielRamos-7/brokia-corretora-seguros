'use client';

// Tabela paginada no servidor (PRD, seção 12.5), no padrão "Table" da seção Componentes da
// aplicação do DS: painel branco rounded-panel, cabeçalho uppercase tracking-widest forest-600,
// linhas divididas por forest-900/5 com hover forest-50, números em mono. Abaixo de 768 px vira
// lista de cartões (seção 12.7). Ordenação, seleção, skeleton, vazio e erro embutidos.
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { MouseEvent, ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { errorMessage } from '@/lib/api-error';
import type { Paginated } from '@/lib/api-client';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Icon } from '@/components/ui/icon';
import type { IconName } from '@/components/ui/icons';
import { Pagination } from '@/components/ui/pagination';
import { Skeleton } from '@/components/ui/skeleton';

export interface Column<T> {
  key: string;
  header: string;
  cell: (row: T) => ReactNode;
  align?: 'left' | 'right';
  /** Campo da API (`?sort=campo:direcao`) para ordenar por esta coluna. */
  sortField?: string;
  /** Classes da célula (ex.: largura). */
  className?: string;
  /** Esconde a coluna da tabela abaixo deste ponto (continua no cartão). */
  hideBelow?: 'lg' | 'xl' | '2xl';
  /** Fora do cartão do celular (ex.: a coluna que já é o título). */
  hideOnCard?: boolean;
}

export interface DataTableProps<T> {
  columns: Column<T>[];
  /** Página atual (`undefined` enquanto carrega pela primeira vez). */
  page: Paginated<T> | undefined;
  getRowId: (row: T) => string;
  loading?: boolean;
  error?: unknown;
  onRetry?: () => void;
  /** Linha clicável: leva ao detalhe. */
  rowHref?: (row: T) => string;
  onRowClick?: (row: T) => void;
  /** Título do cartão no celular (padrão: célula da primeira coluna). */
  cardTitle?: (row: T) => ReactNode;
  /** Ações à direita de cada linha (botões de ícone). */
  rowActions?: (row: T) => ReactNode;
  empty: ReactNode;
  onPageChange: (page: number) => void;
  sort?: string;
  onSortChange?: (sort: string) => void;
  /** Seleção de linhas (ex.: pagamento em lote). */
  selection?: { selected: ReadonlySet<string>; onChange: (next: Set<string>) => void };
  /** Rótulo acessível da tabela. */
  label: string;
  /** Linhas fantasmas do carregamento. */
  skeletonRows?: number;
  className?: string;
}

const hideBelow = {
  lg: 'hidden lg:table-cell',
  xl: 'hidden xl:table-cell',
  '2xl': 'hidden 2xl:table-cell',
};

function isInteractive(target: EventTarget | null): boolean {
  return target instanceof Element && !!target.closest('a, button, input, select, label');
}

function SortButton({
  column,
  sort,
  onSortChange,
}: {
  column: { header: string; sortField: string; align?: 'left' | 'right' };
  sort: string | undefined;
  onSortChange: (sort: string) => void;
}) {
  const [field, dir] = (sort ?? '').split(':');
  const active = field === column.sortField;
  const nextDir = active && dir === 'asc' ? 'desc' : 'asc';
  return (
    <button
      type="button"
      onClick={() => onSortChange(`${column.sortField}:${nextDir}`)}
      className={cn(
        'group/sort inline-flex items-center gap-1.5 uppercase transition-colors hover:text-forest-950',
        active && 'text-forest-950',
        column.align === 'right' && 'flex-row-reverse',
      )}
    >
      {column.header}
      <Icon
        name={
          active
            ? dir === 'asc'
              ? 'lucide:arrow-up'
              : 'lucide:arrow-down'
            : 'lucide:arrow-up-down'
        }
        size={12}
        className={cn(!active && 'opacity-40 group-hover/sort:opacity-100')}
      />
    </button>
  );
}

function SelectBox({
  checked,
  indeterminate,
  onChange,
  label,
}: {
  checked: boolean;
  indeterminate?: boolean;
  onChange: (checked: boolean) => void;
  label: string;
}) {
  return (
    <span className="relative flex size-5 items-center justify-center">
      <input
        type="checkbox"
        aria-label={label}
        checked={checked}
        ref={(el) => {
          if (el) el.indeterminate = !!indeterminate;
        }}
        onChange={(event) => onChange(event.target.checked)}
        className="peer size-5 cursor-pointer appearance-none rounded-md border border-forest-900/20 bg-white transition-all checked:border-emerald-500 checked:bg-emerald-500 indeterminate:border-emerald-500 indeterminate:bg-emerald-500 hover:border-emerald-500/50 focus-visible:ring-4 focus-visible:ring-emerald-500/15 focus-visible:outline-none"
      />
      <Icon
        name={indeterminate ? 'lucide:minus' : 'lucide:check'}
        size={14}
        className="pointer-events-none absolute text-forest-950 opacity-0 peer-checked:opacity-100 peer-indeterminate:opacity-100"
      />
    </span>
  );
}

export function DataTable<T>({
  columns,
  page,
  getRowId,
  loading,
  error,
  onRetry,
  rowHref,
  onRowClick,
  cardTitle,
  rowActions,
  empty,
  onPageChange,
  sort,
  onSortChange,
  selection,
  label,
  skeletonRows = 6,
  className,
}: DataTableProps<T>) {
  const router = useRouter();
  const rows = page?.data ?? [];
  const showSkeleton = !page && !error;
  const clickable = !!rowHref || !!onRowClick;

  const activate = (row: T, event: MouseEvent) => {
    if (isInteractive(event.target)) return;
    if (onRowClick) onRowClick(row);
    else if (rowHref) router.push(rowHref(row));
  };

  const allIds = rows.map(getRowId);
  const selectedOnPage = selection ? allIds.filter((id) => selection.selected.has(id)) : [];
  const toggleAll = (checked: boolean) => {
    if (!selection) return;
    const next = new Set(selection.selected);
    for (const id of allIds) {
      if (checked) next.add(id);
      else next.delete(id);
    }
    selection.onChange(next);
  };
  const toggleOne = (id: string, checked: boolean) => {
    if (!selection) return;
    const next = new Set(selection.selected);
    if (checked) next.add(id);
    else next.delete(id);
    selection.onChange(next);
  };

  const titleOf = (row: T) =>
    cardTitle ? cardTitle(row) : columns[0] ? columns[0].cell(row) : null;
  // A célula-título é o alvo acessível pelo teclado (a linha toda também responde ao clique).
  const linkTitle = (row: T, content: ReactNode) =>
    rowHref ? (
      <Link href={rowHref(row)} className="hover:text-emerald-700 focus-visible:underline">
        {content}
      </Link>
    ) : onRowClick ? (
      <button
        type="button"
        onClick={() => onRowClick(row)}
        className="text-left hover:text-emerald-700 focus-visible:underline focus-visible:outline-none"
      >
        {content}
      </button>
    ) : (
      content
    );

  let body: ReactNode;
  if (error && !page) {
    body = (
      <EmptyState
        icon="lucide:circle-alert"
        title="Não foi possível carregar"
        description={errorMessage(error)}
        action={
          onRetry && (
            <Button variant="secondary" icon="lucide:refresh-cw" onClick={onRetry}>
              Tentar de novo
            </Button>
          )
        }
      />
    );
  } else if (showSkeleton) {
    body = (
      <div aria-busy="true" aria-label="Carregando" className="flex flex-col gap-3 p-4 md:p-6">
        {Array.from({ length: skeletonRows }, (_, i) => (
          <div key={i} className="flex items-center gap-4">
            <Skeleton className="h-4 w-1/3" />
            <Skeleton className="hidden h-4 flex-1 md:block" />
            <Skeleton className="h-4 w-20" />
          </div>
        ))}
      </div>
    );
  } else if (rows.length === 0) {
    body = empty;
  } else {
    body = (
      <>
        {/* Tabela: a partir de 768 px */}
        <div className="hidden overflow-x-auto md:block">
          <table className="w-full text-left text-sm" aria-label={label}>
            <thead>
              <tr className="border-b border-forest-900/5">
                {selection && (
                  <th scope="col" className="w-12 py-4 pl-6">
                    <SelectBox
                      label="Selecionar todos desta página"
                      checked={selectedOnPage.length > 0 && selectedOnPage.length === allIds.length}
                      indeterminate={
                        selectedOnPage.length > 0 && selectedOnPage.length < allIds.length
                      }
                      onChange={toggleAll}
                    />
                  </th>
                )}
                {columns.map((column) => (
                  <th
                    key={column.key}
                    scope="col"
                    aria-sort={
                      column.sortField && sort?.startsWith(`${column.sortField}:`)
                        ? sort.endsWith(':asc')
                          ? 'ascending'
                          : 'descending'
                        : undefined
                    }
                    className={cn(
                      'px-6 py-4 text-[10px] font-semibold tracking-widest whitespace-nowrap text-forest-600 uppercase',
                      column.align === 'right' && 'text-right',
                      column.hideBelow && hideBelow[column.hideBelow],
                    )}
                  >
                    {column.sortField && onSortChange ? (
                      <SortButton
                        column={{ ...column, sortField: column.sortField }}
                        sort={sort}
                        onSortChange={onSortChange}
                      />
                    ) : (
                      column.header
                    )}
                  </th>
                ))}
                {rowActions && (
                  <th scope="col" className="w-px px-6 py-4">
                    <span className="sr-only">Ações</span>
                  </th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-forest-900/5">
              {rows.map((row) => {
                const id = getRowId(row);
                return (
                  <tr
                    key={id}
                    onClick={clickable ? (event) => activate(row, event) : undefined}
                    className={cn(
                      'transition-colors hover:bg-forest-50',
                      clickable && 'cursor-pointer',
                      selection?.selected.has(id) && 'bg-emerald-50/60',
                    )}
                  >
                    {selection && (
                      <td className="py-4 pl-6">
                        <SelectBox
                          label="Selecionar linha"
                          checked={selection.selected.has(id)}
                          onChange={(checked) => toggleOne(id, checked)}
                        />
                      </td>
                    )}
                    {columns.map((column, index) => (
                      <td
                        key={column.key}
                        className={cn(
                          'px-6 py-4 align-middle text-forest-700',
                          index === 0 && 'font-medium text-forest-950',
                          column.align === 'right' && 'text-right',
                          column.hideBelow && hideBelow[column.hideBelow],
                          column.className,
                        )}
                      >
                        {index === 0 ? linkTitle(row, column.cell(row)) : column.cell(row)}
                      </td>
                    ))}
                    {rowActions && (
                      <td className="px-4 py-2 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1">{rowActions(row)}</div>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Cartões: abaixo de 768 px */}
        <ul className="flex flex-col gap-3 p-3 md:hidden" aria-label={label}>
          {rows.map((row) => {
            const id = getRowId(row);
            const fields = columns.slice(cardTitle ? 0 : 1).filter((c) => !c.hideOnCard);
            return (
              <li
                key={id}
                onClick={clickable ? (event) => activate(row, event) : undefined}
                className={cn(
                  'rounded-tile border border-forest-900/5 bg-white p-4 transition-colors',
                  clickable && 'cursor-pointer active:bg-forest-50',
                  selection?.selected.has(id) && 'border-emerald-500/30 bg-emerald-50/60',
                )}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-start gap-3">
                    {selection && (
                      <SelectBox
                        label="Selecionar"
                        checked={selection.selected.has(id)}
                        onChange={(checked) => toggleOne(id, checked)}
                      />
                    )}
                    <div className="min-w-0 font-medium wrap-break-word text-forest-950">
                      {linkTitle(row, titleOf(row))}
                    </div>
                  </div>
                  {rowActions && <div className="-mt-1 -mr-1 flex gap-1">{rowActions(row)}</div>}
                </div>
                {fields.length > 0 && (
                  <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2.5">
                    {fields.map((column) => (
                      <div key={column.key} className="min-w-0">
                        <dt className="text-[10px] font-semibold tracking-widest text-forest-600 uppercase">
                          {column.header}
                        </dt>
                        <dd className="mt-0.5 truncate text-sm text-forest-800">
                          {column.cell(row)}
                        </dd>
                      </div>
                    ))}
                  </dl>
                )}
              </li>
            );
          })}
        </ul>
      </>
    );
  }

  return (
    <section
      className={cn(
        'relative overflow-hidden rounded-panel border border-forest-900/5 bg-white shadow-card',
        className,
      )}
    >
      {loading && page && (
        <div
          aria-hidden
          className="absolute inset-x-0 top-0 h-0.5 animate-shimmer bg-linear-to-r from-transparent via-emerald-400 to-transparent"
        />
      )}
      {body}
      {page && page.meta.total > 0 && (
        <div className="border-t border-forest-900/5 px-4 py-4 md:px-6">
          <Pagination meta={page.meta} onPageChange={onPageChange} />
        </div>
      )}
    </section>
  );
}

/** Botão de ícone para `rowActions` (editar, excluir...). */
export function RowAction({
  icon,
  label,
  onClick,
  danger,
}: {
  icon: IconName;
  label: string;
  onClick: () => void;
  danger?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className={cn(
        'flex size-9 items-center justify-center rounded-xl text-forest-500 transition-colors',
        danger
          ? 'hover:bg-danger-50 hover:text-danger-700'
          : 'hover:bg-forest-100 hover:text-forest-950',
      )}
    >
      <Icon name={icon} size={18} />
    </button>
  );
}
