'use client';

// Membros e convites (PRD, seção 8.2): lista de membros com papel e carteira, convites com
// reenvio e cancelamento, alteração de papel, transferência de titularidade e remoção. Os botões
// seguem `permissions`; ações que a API recusa para qualquer papel (mexer no proprietário ou em
// si mesmo) nem aparecem.
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import {
  ROLE_LABELS,
  type InvitationResponse,
  type InvitationStatus,
  type MemberResponse,
} from '@brokia/shared';
import { DataTable, RowAction, type Column } from '@/components/data/data-table';
import { FilterBar } from '@/components/data/filter-bar';
import { StatusBadge } from '@/components/domain/status-badge';
import { PageHeader } from '@/components/layout/page-header';
import { Avatar } from '@/components/layout/user-menu';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { Icon } from '@/components/ui/icon';
import type { SelectOption } from '@/components/ui/select';
import { TabPanel, Tabs } from '@/components/ui/tabs';
import { toast } from '@/components/ui/toast';
import { useListParams } from '@/hooks/use-list-params';
import { useMeData } from '@/hooks/use-me';
import { usePermissions } from '@/hooks/use-permissions';
import { useResourceList, useResourceMutation } from '@/hooks/use-resource';
import { errorMessage } from '@/lib/api-error';
import { formatDate } from '@/lib/format';
import { ROLE_OPTIONS } from '@/lib/options';
import { RESOURCES } from '@/lib/query-client';
import {
  InviteDialog,
  RemoveMemberDialog,
  RoleDialog,
  TransferOwnershipDialog,
} from './member-dialogs';

type Tab = 'members' | 'invitations';
const TAB_ID = 'members-settings';

const INVITATION_STATUS: Record<InvitationStatus, { label: string; badge: string }> = {
  pending: { label: 'Pendente', badge: 'PENDING' },
  accepted: { label: 'Aceito', badge: 'COMPLETED' },
  canceled: { label: 'Cancelado', badge: 'CANCELLED' },
  expired: { label: 'Vencido', badge: 'EXPIRED' },
};

const INVITATION_STATUS_OPTIONS: SelectOption[] = (
  Object.keys(INVITATION_STATUS) as InvitationStatus[]
).map((value) => ({ value, label: INVITATION_STATUS[value].label }));

/** Pendente e vencido ainda podem ser reenviados ou cancelados. */
const isOpen = (status: InvitationStatus) => status === 'pending' || status === 'expired';

function RoleChip({ role }: { role: MemberResponse['role'] }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-lg border border-forest-900/5 bg-forest-50 px-2.5 py-1 text-xs font-medium whitespace-nowrap text-forest-800">
      {role === 'owner' && <Icon name="lucide:crown" size={12} className="text-emerald-600" />}
      {ROLE_LABELS[role]}
    </span>
  );
}

function MembersTab() {
  const me = useMeData();
  const { can } = usePermissions();
  const params = useListParams({ filters: ['role'] as const });
  const list = useResourceList<MemberResponse>(RESOURCES.members, params.query);
  const [editing, setEditing] = useState<MemberResponse | null>(null);
  const [transferring, setTransferring] = useState<MemberResponse | null>(null);
  const [removing, setRemoving] = useState<MemberResponse | null>(null);

  const canUpdate = can('member', 'update');
  const canDelete = can('member', 'delete');
  const canTransfer = can('member', 'transfer-ownership');
  const manageable = (m: MemberResponse) => m.role !== 'owner' && m.userId !== me.user.id;

  const columns: Column<MemberResponse>[] = [
    {
      key: 'name',
      header: 'Membro',
      hideOnCard: true,
      cell: (m) => (
        <span className="flex items-center gap-3">
          <Avatar name={m.name} />
          <span className="flex min-w-0 flex-col">
            <span className="truncate">
              {m.name}
              {m.userId === me.user.id && (
                <span className="ml-2 text-xs font-normal text-forest-500">(você)</span>
              )}
            </span>
            <span className="truncate text-xs font-normal text-forest-600">{m.email}</span>
          </span>
        </span>
      ),
    },
    { key: 'role', header: 'Papel', cell: (m) => <RoleChip role={m.role} /> },
    {
      key: 'portfolio',
      header: 'Carteira',
      hideBelow: 'lg',
      cell: (m) =>
        m.partnerId ? (
          <Link
            href={`${m.role === 'agent' ? '/agents' : '/producers'}/${m.partnerId}`}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-emerald-700 hover:text-emerald-800"
          >
            <Icon name="lucide:link" size={14} />
            Ver cadastro
          </Link>
        ) : m.role === 'agent' || m.role === 'producer' ? (
          <span className="text-sm text-warning-700">Sem cadastro vinculado</span>
        ) : (
          '—'
        ),
    },
    {
      key: 'since',
      header: 'Desde',
      hideBelow: 'xl',
      cell: (m) => <span className="font-mono whitespace-nowrap">{formatDate(m.createdAt)}</span>,
    },
  ];

  const hasActions = canUpdate || canDelete || canTransfer;

  return (
    <>
      <FilterBar
        search={params.q}
        onSearch={params.setSearch}
        searchPlaceholder="Buscar por nome ou e-mail"
        filters={[
          {
            name: 'role',
            label: 'Papel',
            allLabel: 'Todos os papéis',
            options: ROLE_OPTIONS,
            value: params.filters.role,
            onChange: (v) => params.setFilter('role', v),
          },
        ]}
        hasActiveFilters={params.hasActiveFilters}
        onClear={params.clear}
      />
      <DataTable
        label="Membros"
        columns={columns}
        page={list.data}
        loading={list.isFetching}
        error={list.error}
        onRetry={() => list.refetch()}
        getRowId={(m) => m.id}
        cardTitle={(m) => (
          <span className="flex min-w-0 flex-col">
            <span className="truncate">{m.name}</span>
            <span className="truncate text-xs font-normal text-forest-600">{m.email}</span>
          </span>
        )}
        onPageChange={params.setPage}
        rowActions={
          hasActions
            ? (m) =>
                manageable(m) && (
                  <>
                    {canUpdate && (
                      <RowAction
                        icon="lucide:user-cog"
                        label="Alterar papel"
                        onClick={() => setEditing(m)}
                      />
                    )}
                    {canTransfer && (
                      <RowAction
                        icon="lucide:crown"
                        label="Transferir titularidade"
                        onClick={() => setTransferring(m)}
                      />
                    )}
                    {canDelete && (
                      <RowAction
                        icon="lucide:trash-2"
                        label="Remover da corretora"
                        danger
                        onClick={() => setRemoving(m)}
                      />
                    )}
                  </>
                )
            : undefined
        }
        empty={
          <EmptyState
            icon="lucide:search"
            title="Nenhum membro encontrado"
            description="Ajuste a busca ou limpe os filtros."
          />
        }
      />
      <RoleDialog member={editing} onClose={() => setEditing(null)} />
      <TransferOwnershipDialog member={transferring} onClose={() => setTransferring(null)} />
      <RemoveMemberDialog member={removing} onClose={() => setRemoving(null)} />
    </>
  );
}

function InvitationsTab({ onInvite }: { onInvite?: () => void }) {
  const { can } = usePermissions();
  const params = useListParams({ filters: ['status'] as const });
  const list = useResourceList<InvitationResponse>(RESOURCES.invitations, params.query);
  const [canceling, setCanceling] = useState<InvitationResponse | null>(null);

  const resend = useResourceMutation<unknown, InvitationResponse>(
    RESOURCES.invitations,
    (inv) => ({ path: `/invitations/${inv.id}/resend`, method: 'POST' }),
    {
      onSuccess: (_, inv) => toast.success(`Convite reenviado para ${inv.email}.`),
      onError: (error) => toast.error(errorMessage(error)),
    },
  );
  const cancel = useResourceMutation<unknown, InvitationResponse>(
    RESOURCES.invitations,
    (inv) => ({ path: `/invitations/${inv.id}`, method: 'DELETE' }),
    {
      onSuccess: () => {
        setCanceling(null);
        toast.success('Convite cancelado.');
      },
      onError: (error) => {
        setCanceling(null);
        toast.error(errorMessage(error));
      },
    },
  );

  const canResend = can('invitation', 'resend');
  const canCancel = can('invitation', 'cancel');

  const columns: Column<InvitationResponse>[] = [
    {
      key: 'email',
      header: 'E-mail',
      hideOnCard: true,
      cell: (i) => <span className="break-all">{i.email}</span>,
    },
    { key: 'role', header: 'Papel', cell: (i) => <RoleChip role={i.role} /> },
    {
      key: 'status',
      header: 'Status',
      cell: (i) => (
        <StatusBadge status={INVITATION_STATUS[i.status].badge}>
          {INVITATION_STATUS[i.status].label}
        </StatusBadge>
      ),
    },
    {
      key: 'inviter',
      header: 'Convidado por',
      hideBelow: 'lg',
      cell: (i) => i.inviter.name,
    },
    {
      key: 'expires',
      header: 'Validade',
      hideBelow: 'xl',
      cell: (i) =>
        isOpen(i.status) ? (
          <span className="font-mono whitespace-nowrap">{formatDate(i.expiresAt)}</span>
        ) : (
          '—'
        ),
    },
  ];

  return (
    <>
      <FilterBar
        filters={[
          {
            name: 'status',
            label: 'Status',
            allLabel: 'Todos os status',
            options: INVITATION_STATUS_OPTIONS,
            value: params.filters.status,
            onChange: (v) => params.setFilter('status', v),
          },
        ]}
        hasActiveFilters={params.hasActiveFilters}
        onClear={params.clear}
      />
      <DataTable
        label="Convites"
        columns={columns}
        page={list.data}
        loading={list.isFetching}
        error={list.error}
        onRetry={() => list.refetch()}
        getRowId={(i) => i.id}
        cardTitle={(i) => <span className="break-all">{i.email}</span>}
        onPageChange={params.setPage}
        rowActions={
          canResend || canCancel
            ? (i) =>
                isOpen(i.status) && (
                  <>
                    {canResend && (
                      <RowAction
                        icon={
                          resend.isPending && resend.variables?.id === i.id
                            ? 'lucide:loader-circle'
                            : 'lucide:send'
                        }
                        label="Reenviar convite"
                        onClick={() => {
                          if (!resend.isPending) resend.mutate(i);
                        }}
                      />
                    )}
                    {canCancel && (
                      <RowAction
                        icon="lucide:x"
                        label="Cancelar convite"
                        danger
                        onClick={() => setCanceling(i)}
                      />
                    )}
                  </>
                )
            : undefined
        }
        empty={
          params.hasActiveFilters ? (
            <EmptyState
              icon="lucide:search"
              title="Nenhum convite encontrado"
              description="Ajuste o filtro ou limpe-o para ver todos."
            />
          ) : (
            <EmptyState
              icon="lucide:mail"
              title="Nenhum convite enviado"
              description="Convide a equipe, os agentes e os produtores para usar a Brokia."
              action={
                onInvite && (
                  <Button variant="dark" icon="lucide:user-plus" onClick={onInvite}>
                    Convidar membro
                  </Button>
                )
              }
            />
          )
        }
      />
      <ConfirmDialog
        open={!!canceling}
        onClose={() => setCanceling(null)}
        onConfirm={() => canceling && cancel.mutate(canceling)}
        loading={cancel.isPending}
        title="Cancelar convite?"
        description={`O link enviado para ${canceling?.email ?? 'o convidado'} deixa de funcionar. Você pode convidar de novo depois.`}
        confirmLabel="Cancelar convite"
        tone="danger"
      />
    </>
  );
}

export function MembersSettings() {
  const { can } = usePermissions();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [inviting, setInviting] = useState(false);

  const canSeeInvitations = can('invitation', 'read');
  const canInvite = can('invitation', 'create');
  const tab: Tab =
    canSeeInvitations && searchParams.get('tab') === 'invitations' ? 'invitations' : 'members';
  const setTab = (next: Tab) =>
    router.replace(next === 'members' ? pathname : `${pathname}?tab=${next}`, { scroll: false });
  const openInvite = canInvite ? () => setInviting(true) : undefined;

  return (
    <div className="animate-rise">
      <PageHeader
        eyebrow="Configurações"
        title={
          <>
            Membros da <span className="text-forest-800">corretora</span>
          </>
        }
        description="Quem acessa a Brokia, com que papel, e os convites em aberto."
        actions={
          openInvite && (
            <Button variant="dark" icon="lucide:user-plus" onClick={openInvite}>
              Convidar membro
            </Button>
          )
        }
      />
      {canSeeInvitations && (
        <Tabs
          items={[
            { value: 'members', label: 'Membros' },
            { value: 'invitations', label: 'Convites' },
          ]}
          value={tab}
          onChange={setTab}
          label="Membros e convites"
          idPrefix={TAB_ID}
          className="mb-6"
        />
      )}
      <TabPanel idPrefix={TAB_ID} value={tab}>
        {tab === 'members' ? <MembersTab /> : <InvitationsTab onInvite={openInvite} />}
      </TabPanel>
      <InviteDialog
        open={inviting}
        onClose={() => {
          setInviting(false);
          if (canSeeInvitations) setTab('invitations');
        }}
      />
    </div>
  );
}
