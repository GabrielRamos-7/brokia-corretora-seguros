'use client';

// Paginação das listas (`meta` de `{ data, meta }`, PRD seção 5.5): contagem à esquerda,
// anterior/próxima à direita.
import { cn } from '@/lib/cn';
import { Icon } from './icon';

export interface PageMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

const arrow =
  'flex size-10 items-center justify-center rounded-xl border border-forest-900/10 bg-white text-forest-700 transition-colors hover:border-forest-950 hover:bg-forest-950 hover:text-white disabled:pointer-events-none disabled:opacity-40';

export function Pagination({
  meta,
  onPageChange,
  className,
}: {
  meta: PageMeta;
  onPageChange: (page: number) => void;
  className?: string;
}) {
  if (meta.total === 0) return null;
  const from = (meta.page - 1) * meta.pageSize + 1;
  const to = Math.min(meta.total, meta.page * meta.pageSize);
  return (
    <nav
      aria-label="Paginação"
      className={cn('flex items-center justify-between gap-4', className)}
    >
      <p className="text-sm text-forest-600">
        <span className="font-mono text-forest-950">
          {from}–{to}
        </span>{' '}
        de <span className="font-mono text-forest-950">{meta.total}</span>
      </p>
      <div className="flex items-center gap-2">
        <button
          type="button"
          className={arrow}
          disabled={meta.page <= 1}
          onClick={() => onPageChange(meta.page - 1)}
          aria-label="Página anterior"
        >
          <Icon name="lucide:chevron-left" size={18} />
        </button>
        <span className="min-w-16 text-center font-mono text-xs text-forest-600">
          {meta.page} / {Math.max(1, meta.totalPages)}
        </span>
        <button
          type="button"
          className={arrow}
          disabled={meta.page >= meta.totalPages}
          onClick={() => onPageChange(meta.page + 1)}
          aria-label="Próxima página"
        >
          <Icon name="lucide:chevron-right" size={18} />
        </button>
      </div>
    </nav>
  );
}
