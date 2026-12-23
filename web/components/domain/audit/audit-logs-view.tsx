'use client';

// Lista do log de auditoria (PRD, seção 8.20): filtros por ação, tipo de registro e período, mais
// recentes primeiro, detalhe em painel lateral. Na corretora usa GET /audit-logs (owner/admin);
// na área do superadmin, GET /admin/audit-logs (global, com a corretora de cada registro).
import { useState, type ReactNode } from 'react';
import { DataTable } from '@/components/data/data-table';
import { FilterBar } from '@/components/data/filter-bar';
import { PERIOD_OPTIONS, periodRange } from '@/components/domain/commissions/period';
import { EmptyState } from '@/components/ui/empty-state';
import { useListParams, type ListParams } from '@/hooks/use-list-params';
import { useResourceList } from '@/hooks/use-resource';
import { AUDIT_ACTION_OPTIONS, AUDIT_ENTITY_OPTIONS } from '@/lib/audit';
import { RESOURCES } from '@/lib/query-client';
import { auditColumns, AuditLogDrawer, type AuditLogRow } from './audit-log';

const FILTERS = [
  'action',
  'entityType',
  'period',
  'brokerageId',
  'actorUserId',
  'entityId',
] as const;
type AuditFilter = (typeof FILTERS)[number];

export function AuditLogsView({
  scope,
  header,
  trailing,
}: {
  scope: 'brokerage' | 'platform';
  header: ReactNode;
  /** Ex.: aviso do filtro por corretora vindo de outra tela (recebe as linhas da página). */
  trailing?: (params: ListParams<AuditFilter>, rows: AuditLogRow[]) => ReactNode;
}) {
  const params = useListParams({ filters: FILTERS });
  const { filters, page } = params;
  const range = periodRange(filters.period);
  // A API não tem busca textual nem ordenação: só filtros exatos (ação, registro...) e período.
  const query = {
    page,
    pageSize: 20,
    action: filters.action || undefined,
    entityType: filters.entityType || undefined,
    entityId: filters.entityId || undefined,
    actorUserId: filters.actorUserId || undefined,
    brokerageId: scope === 'platform' ? filters.brokerageId || undefined : undefined,
    from: range.from,
    to: range.to,
  };
  const list = useResourceList<AuditLogRow>(
    scope === 'platform' ? RESOURCES.adminAuditLogs : RESOURCES.auditLogs,
    query,
  );
  const [selected, setSelected] = useState<AuditLogRow | null>(null);
  const [open, setOpen] = useState(false);

  const columns = auditColumns<AuditLogRow>(
    scope === 'platform' ? { brokerage: (log) => log.brokerage?.name ?? null } : {},
  );

  return (
    <div className="animate-rise">
      {header}

      <FilterBar
        filters={[
          {
            name: 'action',
            label: 'Ação',
            allLabel: 'Todas as ações',
            options: AUDIT_ACTION_OPTIONS,
            value: filters.action,
            onChange: (v) => params.setFilter('action', v),
          },
          {
            name: 'entityType',
            label: 'Registro',
            allLabel: 'Todos os tipos',
            options: AUDIT_ENTITY_OPTIONS,
            value: filters.entityType,
            onChange: (v) => params.setFilter('entityType', v),
          },
          {
            name: 'period',
            label: 'Período',
            allLabel: 'Todo o período',
            options: PERIOD_OPTIONS,
            value: filters.period,
            onChange: (v) => params.setFilter('period', v),
          },
        ]}
        hasActiveFilters={params.hasActiveFilters}
        onClear={params.clear}
        trailing={trailing?.(params, list.data?.data ?? [])}
      />

      <DataTable
        label="Registros de auditoria"
        columns={columns}
        page={list.data}
        loading={list.isFetching}
        error={list.error}
        onRetry={() => list.refetch()}
        getRowId={(log) => log.id}
        onRowClick={(log) => {
          setSelected(log);
          setOpen(true);
        }}
        onPageChange={params.setPage}
        empty={
          params.hasActiveFilters ? (
            <EmptyState
              icon="lucide:search"
              title="Nenhum registro encontrado"
              description="Ajuste ou limpe os filtros."
            />
          ) : (
            <EmptyState
              icon="lucide:history"
              title="Nenhum registro de auditoria"
              description="As ações feitas na plataforma aparecem aqui assim que acontecem."
            />
          )
        }
      />

      <AuditLogDrawer log={selected} open={open} onClose={() => setOpen(false)} />
    </div>
  );
}
