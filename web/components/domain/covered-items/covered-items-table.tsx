'use client';

// Itens cobertos de um cliente (aba "Itens cobertos" do detalhe): tipo, descrição, identificador
// (placa, CEP+número, CPF) e status; leva ao detalhe do item.
import { useState } from 'react';
import { COVERED_ITEM_TYPE_LABELS, type CoveredItemResponse } from '@brokia/shared';
import { DataTable, type Column } from '@/components/data/data-table';
import { RecordStatusBadge } from '@/components/domain/record-status';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Icon } from '@/components/ui/icon';
import { Select } from '@/components/ui/select';
import { useResourceList } from '@/hooks/use-resource';
import { COVERED_ITEM_TYPE_OPTIONS } from '@/lib/options';
import { RESOURCES } from '@/lib/query-client';
import { COVERED_ITEM_ICONS } from './fields';

const columns: Column<CoveredItemResponse>[] = [
  {
    key: 'description',
    header: 'Item',
    sortField: 'description',
    cell: (item) => (
      <span className="flex items-center gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-forest-50 text-forest-600">
          <Icon name={COVERED_ITEM_ICONS[item.type]} size={18} />
        </span>
        <span>{item.description}</span>
      </span>
    ),
    hideOnCard: true,
  },
  { key: 'type', header: 'Tipo', cell: (item) => COVERED_ITEM_TYPE_LABELS[item.type] },
  {
    key: 'identifier',
    header: 'Identificador',
    cell: (item) => (item.identifier ? <span className="font-mono">{item.identifier}</span> : '—'),
  },
  { key: 'status', header: 'Status', cell: (item) => <RecordStatusBadge status={item.status} /> },
];

export function CoveredItemsTable({
  clientId,
  canCreate,
  onCreate,
}: {
  clientId: string;
  canCreate: boolean;
  onCreate: () => void;
}) {
  const [page, setPage] = useState(1);
  const [type, setType] = useState('');
  const [sort, setSort] = useState('createdAt:desc');
  const list = useResourceList<CoveredItemResponse>(RESOURCES.coveredItems, {
    clientId,
    type: type || undefined,
    page,
    pageSize: 10,
    sort,
  });

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="w-full sm:w-56">
          <Select
            aria-label="Filtrar por tipo"
            value={type}
            onChange={(event) => {
              setType(event.target.value);
              setPage(1);
            }}
            options={[{ value: '', label: 'Todos os tipos' }, ...COVERED_ITEM_TYPE_OPTIONS]}
          />
        </div>
        {canCreate && (
          <Button variant="dark" icon="lucide:plus" onClick={onCreate}>
            Novo item coberto
          </Button>
        )}
      </div>
      <DataTable
        label="Itens cobertos do cliente"
        columns={columns}
        page={list.data}
        loading={list.isFetching}
        error={list.error}
        onRetry={() => list.refetch()}
        getRowId={(item) => item.id}
        rowHref={(item) => `/covered-items/${item.id}`}
        cardTitle={(item) => item.description}
        sort={sort}
        onSortChange={setSort}
        onPageChange={setPage}
        skeletonRows={3}
        empty={
          <EmptyState
            icon="lucide:car"
            title={type ? 'Nenhum item deste tipo' : 'Nenhum item coberto'}
            description="Veículos, imóveis, vidas e outros bens do cliente que entram nas propostas."
            action={
              canCreate && !type ? (
                <Button variant="secondary" icon="lucide:plus" onClick={onCreate}>
                  Cadastrar o primeiro item
                </Button>
              ) : undefined
            }
          />
        }
      />
    </div>
  );
}
