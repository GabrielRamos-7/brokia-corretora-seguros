'use client';

// Filtro por corretora vindo do detalhe da corretora (`?brokerageId=`). O nome sai das próprias
// linhas da lista (cada item traz a corretora), sem uma consulta extra (que geraria `admin.read`).
import { Icon } from '@/components/ui/icon';

export function BrokerageFilterChip({
  name,
  onClear,
}: {
  name: string | null | undefined;
  onClear: () => void;
}) {
  return (
    <span className="inline-flex h-10 max-w-full items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-50/60 pr-1 pl-3 text-sm text-forest-900">
      <Icon name="lucide:building-2" size={16} className="shrink-0 text-emerald-700" />
      <span className="truncate">{name ?? 'Uma corretora'}</span>
      <button
        type="button"
        onClick={onClear}
        aria-label="Remover o filtro de corretora"
        className="flex size-8 shrink-0 items-center justify-center rounded-lg text-forest-600 transition-colors hover:bg-white hover:text-forest-950"
      >
        <Icon name="lucide:x" size={14} />
      </button>
    </span>
  );
}
