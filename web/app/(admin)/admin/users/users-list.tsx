'use client';

// Usuários da plataforma (PRD, seção 9.19): busca por nome ou e-mail, filtros de papel de
// plataforma, bloqueio e corretora (vindo do detalhe da corretora). Bloquear revoga as sessões;
// o superadmin não pode bloquear a si mesmo (a API também recusa com 422).
import { useState } from 'react';
import { ROLE_LABELS, isTenantRole, type AdminUserItem } from '@brokia/shared';
import { BANNED_OPTIONS, PLATFORM_ROLE_OPTIONS } from '@/components/admin/admin-options';
import { BrokerageFilterChip } from '@/components/admin/brokerage-filter-chip';
import { DataTable, RowAction, type Column } from '@/components/data/data-table';
import { FilterBar } from '@/components/data/filter-bar';
import { PageHeader } from '@/components/layout/page-header';
import { Badge } from '@/components/ui/badge';
import { EmptyState } from '@/components/ui/empty-state';
import { useListParams } from '@/hooks/use-list-params';
import { useMe } from '@/hooks/use-me';
import { useResourceList } from '@/hooks/use-resource';
import { formatDate, formatDateTime, formatInt } from '@/lib/format';
import { RESOURCES } from '@/lib/query-client';
import { BanUserDialog, UnbanUserDialog } from './ban-dialogs';

function roleLabel(role: string): string {
  return isTenantRole(role) ? ROLE_LABELS[role] : role;
}

const columns: Column<AdminUserItem>[] = [
  {
    key: 'name',
    header: 'Usuário',
    cell: (u) => (
      <span className="flex min-w-0 flex-col">
        <span className="flex items-center gap-2">
          <span className="truncate">{u.name}</span>
          {u.role === 'admin' && <Badge tone="forest">Superadmin</Badge>}
        </span>
        <span className="truncate text-xs font-normal text-forest-600">
          {u.email}
          {!u.emailVerified && ' · e-mail não verificado'}
        </span>
      </span>
    ),
  },
  {
    key: 'memberships',
    header: 'Corretoras',
    hideBelow: 'lg',
    cell: (u) =>
      u.memberships.length === 0 ? (
        <span className="text-forest-600">—</span>
      ) : (
        <ul className="flex flex-col gap-0.5">
          {u.memberships.slice(0, 3).map((m) => (
            <li key={m.brokerageId} className="text-sm">
              {m.brokerageName}{' '}
              <span className="text-xs text-forest-600">· {roleLabel(m.role)}</span>
            </li>
          ))}
          {u.memberships.length > 3 && (
            <li className="text-xs text-forest-600">+{u.memberships.length - 3} corretora(s)</li>
          )}
        </ul>
      ),
  },
  {
    key: 'sessions',
    header: 'Sessões ativas',
    align: 'right',
    hideBelow: 'xl',
    cell: (u) => <span className="font-mono">{formatInt(u.activeSessions)}</span>,
  },
  {
    key: 'status',
    header: 'Acesso',
    cell: (u) =>
      u.banned ? (
        <span className="flex flex-col items-start gap-1">
          <Badge tone="danger" dot>
            Bloqueado
          </Badge>
          <span className="text-xs text-forest-600">
            {u.banExpires ? `até ${formatDateTime(u.banExpires)}` : 'por tempo indeterminado'}
          </span>
        </span>
      ) : (
        <Badge tone="emerald" dot>
          Liberado
        </Badge>
      ),
  },
  {
    key: 'createdAt',
    header: 'Criado em',
    hideBelow: '2xl',
    cell: (u) => <span className="font-mono whitespace-nowrap">{formatDate(u.createdAt)}</span>,
  },
];

export function UsersList() {
  const { data: me } = useMe();
  const params = useListParams({ filters: ['role', 'banned', 'brokerageId'] as const });
  const list = useResourceList<AdminUserItem>(RESOURCES.adminUsers, params.query);
  const [action, setAction] = useState<{ kind: 'ban' | 'unban'; user: AdminUserItem } | null>(null);

  const brokerageId = params.filters.brokerageId;
  const brokerageName = brokerageId
    ? list.data?.data.flatMap((u) => u.memberships).find((m) => m.brokerageId === brokerageId)
        ?.brokerageName
    : undefined;

  return (
    <div className="animate-rise">
      <PageHeader
        eyebrow="Plataforma"
        title={
          <>
            Usuários <span className="text-forest-800">da plataforma</span>
          </>
        }
        description="Contas de todas as corretoras. Bloquear encerra as sessões na hora e fica registrado na auditoria."
      />

      <FilterBar
        search={params.q}
        onSearch={params.setSearch}
        searchPlaceholder="Buscar por nome ou e-mail"
        filters={[
          {
            name: 'role',
            label: 'Papel',
            allLabel: 'Todos os papéis',
            options: PLATFORM_ROLE_OPTIONS,
            value: params.filters.role,
            onChange: (v) => params.setFilter('role', v),
          },
          {
            name: 'banned',
            label: 'Acesso',
            allLabel: 'Qualquer acesso',
            options: BANNED_OPTIONS,
            value: params.filters.banned,
            onChange: (v) => params.setFilter('banned', v),
          },
        ]}
        hasActiveFilters={params.hasActiveFilters}
        onClear={params.clear}
        trailing={
          brokerageId ? (
            <BrokerageFilterChip
              name={brokerageName}
              onClear={() => params.setFilter('brokerageId', '')}
            />
          ) : undefined
        }
      />

      <DataTable
        label="Usuários"
        columns={columns}
        page={list.data}
        loading={list.isFetching}
        error={list.error}
        onRetry={() => list.refetch()}
        getRowId={(u) => u.id}
        rowActions={(u) =>
          u.id === me?.user.id ? null : u.banned ? (
            <RowAction
              icon="lucide:user-check"
              label={`Desbloquear ${u.name}`}
              onClick={() => setAction({ kind: 'unban', user: u })}
            />
          ) : (
            <RowAction
              icon="lucide:ban"
              label={`Bloquear ${u.name}`}
              danger
              onClick={() => setAction({ kind: 'ban', user: u })}
            />
          )
        }
        onPageChange={params.setPage}
        empty={
          params.hasActiveFilters ? (
            <EmptyState
              icon="lucide:search"
              title="Nenhum usuário encontrado"
              description="Ajuste a busca ou limpe os filtros."
            />
          ) : (
            <EmptyState
              icon="lucide:users"
              title="Nenhum usuário cadastrado"
              description="As contas aparecem aqui assim que são criadas."
            />
          )
        }
      />

      {action?.kind === 'ban' && (
        <BanUserDialog user={action.user} onClose={() => setAction(null)} />
      )}
      {action?.kind === 'unban' && (
        <UnbanUserDialog user={action.user} onClose={() => setAction(null)} />
      )}
    </div>
  );
}
