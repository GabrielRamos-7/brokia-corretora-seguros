'use client';

// Aba Comissões da apólice (PRD, seção 12.3). Gestão (owner, admin, manager): as comissões da
// apólice com repasses, detalhe e "Liquidar". Agente e produtor: só os próprios repasses desta
// apólice. Staff não vê a aba. Valores e retido vêm da API.
import { useState } from 'react';
import type { CommissionResponse, PolicyResponse } from '@brokia/shared';
import { DataTable, RowAction } from '@/components/data/data-table';
import {
  commissionColumns,
  splitColumns,
} from '@/components/domain/commissions/commission-columns';
import { SettleCommissionDialog } from '@/components/domain/commissions/commission-dialogs';
import { CommissionDrawer } from '@/components/domain/commissions/commission-drawer';
import { SplitTotalsStrip, useSplitsPage } from '@/components/domain/commissions/splits-data';
import { ButtonLink } from '@/components/ui/button';
import { CardHeader } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { usePermissions } from '@/hooks/use-permissions';
import { useResourceList } from '@/hooks/use-resource';
import { formatPercent } from '@/lib/format';
import { RESOURCES } from '@/lib/query-client';

/** A aba aparece para quem lê comissões (gestão) ou repasses (agente e produtor). */
export function canSeePolicyCommissions(can: ReturnType<typeof usePermissions>['can']) {
  return can('commission', 'read') || can('commissionSplit', 'read');
}

function ManagementView({ policy }: { policy: PolicyResponse }) {
  const { can } = usePermissions();
  const canSettle = can('commission', 'settle');
  const [page, setPage] = useState(1);
  const [opened, setOpened] = useState<CommissionResponse | null>(null);
  const [settling, setSettling] = useState<CommissionResponse | null>(null);
  const list = useResourceList<CommissionResponse>(RESOURCES.commissions, {
    policyId: policy.id,
    page,
    pageSize: 20,
    sort: 'competenceDate:desc',
  });

  return (
    <>
      <CardHeader
        title="Comissões da apólice"
        description={`Comissão de ${formatPercent(policy.commissionRatePercent)} sobre o prêmio líquido de cada parcela paga. Repasses: agente ${formatPercent(policy.agentSharePercent)}, produtor ${formatPercent(policy.producerSharePercent)} (congelados na emissão).`}
        actions={
          <ButtonLink href="/commissions" variant="ghost" size="sm" icon="lucide:wallet">
            Todas as comissões
          </ButtonLink>
        }
      />
      <DataTable
        label="Comissões da apólice"
        columns={commissionColumns({ withPolicy: false })}
        page={list.data}
        loading={list.isFetching}
        error={list.error}
        onRetry={() => list.refetch()}
        getRowId={(c) => c.id}
        onRowClick={setOpened}
        rowActions={
          canSettle
            ? (c) =>
                c.status === 'PENDING' ? (
                  <RowAction
                    icon="lucide:check"
                    label="Liquidar comissão"
                    onClick={() => setSettling(c)}
                  />
                ) : null
            : undefined
        }
        onPageChange={setPage}
        empty={
          <EmptyState
            icon="lucide:wallet"
            title="Nenhuma comissão ainda"
            description="A comissão é gerada quando uma parcela é paga (aba Parcelas)."
          />
        }
      />
      {opened && (
        <CommissionDrawer
          commission={opened}
          canSettle={canSettle}
          onSettle={(c) => {
            setOpened(null);
            setSettling(c);
          }}
          onClose={() => setOpened(null)}
        />
      )}
      {settling && (
        <SettleCommissionDialog commission={settling} onClose={() => setSettling(null)} />
      )}
    </>
  );
}

function BeneficiaryView({ policy }: { policy: PolicyResponse }) {
  const [page, setPage] = useState(1);
  const list = useSplitsPage({
    policyId: policy.id,
    page,
    pageSize: 20,
    sort: 'competenceDate:desc',
  });
  return (
    <>
      <SplitTotalsStrip
        totals={list.data?.totals}
        beneficiary
        title="Seus repasses desta apólice"
      />
      <DataTable
        label="Seus repasses desta apólice"
        columns={splitColumns({ withPartner: false, withPolicy: false })}
        page={list.data}
        loading={list.isFetching}
        error={list.error}
        onRetry={() => list.refetch()}
        getRowId={(s) => s.id}
        onPageChange={setPage}
        empty={
          <EmptyState
            icon="lucide:wallet"
            title="Nenhum repasse desta apólice"
            description="Seu repasse aparece quando uma parcela é paga."
          />
        }
      />
    </>
  );
}

export function PolicyCommissionsTab({ policy }: { policy: PolicyResponse }) {
  const { can } = usePermissions();
  return can('commission', 'read') ? (
    <ManagementView policy={policy} />
  ) : (
    <BeneficiaryView policy={policy} />
  );
}
