'use client';

// Aba Repasses: totais do filtro (calculados pela API), filtros por beneficiário, tipo de
// beneficiário, status, tipo e competência; seleção múltipla para pagar em lote, "Pagar saldo
// liberado" do beneficiário filtrado (saldo vindo da API) e pagamento individual na linha.
import { useState } from 'react';
import type { PartnerResponse, SplitPageResponse, SplitResponse } from '@brokia/shared';
import { DataTable, RowAction } from '@/components/data/data-table';
import { FilterBar } from '@/components/data/filter-bar';
import { AsyncSelect, type AsyncOption } from '@/components/forms/async-select';
import { isPayable, splitColumns } from '@/components/domain/commissions/commission-columns';
import { PayBatchDialog, PaySplitDialog } from '@/components/domain/commissions/commission-dialogs';
import { PERIOD_OPTIONS, periodRange } from '@/components/domain/commissions/period';
import { SplitTotalsStrip, useSplitsPage } from '@/components/domain/commissions/splits-data';
import { partnerOption } from '@/components/domain/option-loaders';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { toast } from '@/components/ui/toast';
import { useListParams } from '@/hooks/use-list-params';
import { useResourceDetail } from '@/hooks/use-resource';
import { api, type Paginated } from '@/lib/api-client';
import { errorMessage } from '@/lib/api-error';
import {
  COMMISSION_KIND_OPTIONS,
  optionLabel,
  PARTNER_KIND_OPTIONS,
  SPLIT_STATUS_OPTIONS,
} from '@/lib/options';
import { RESOURCES } from '@/lib/query-client';

const BATCH_LIMIT = 200;

/** Agentes e produtores (ativos ou não: repasses antigos continuam no extrato). */
async function loadBeneficiaries(q: string, signal: AbortSignal): Promise<AsyncOption[]> {
  const page = await api<Paginated<PartnerResponse>>('/partners', {
    query: { q: q || undefined, pageSize: 20, sort: 'name:asc' },
    signal,
  });
  return page.data.map((partner) => ({
    ...partnerOption(partner),
    description: optionLabel(PARTNER_KIND_OPTIONS, partner.kind),
  }));
}

/**
 * Repasses que podem ser pagos agora do beneficiário (pendentes liberados e estornos a descontar),
 * com o saldo calculado pela API para exatamente esse conjunto (`status=PENDING`).
 */
async function loadPayableBatch(partnerId: string) {
  const rows: SplitResponse[] = [];
  let totals: SplitPageResponse['totals'] | undefined;
  for (let page = 1; page <= BATCH_LIMIT / 100; page += 1) {
    const result = await api<SplitPageResponse>('/commission-splits', {
      query: { partnerId, status: 'PENDING', page, pageSize: 100, sort: 'competenceDate:asc' },
    });
    totals ??= result.totals;
    rows.push(...result.data);
    if (page >= result.meta.totalPages) break;
  }
  const ids = rows.filter(isPayable).map((row) => row.id);
  return { ids, totals };
}

export function SplitsTab({ canPay }: { canPay: boolean }) {
  const params = useListParams({
    filters: ['partnerId', 'partnerKind', 'status', 'kind', 'period'] as const,
    defaultSort: 'competenceDate:desc',
  });
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [selectionKey, setSelectionKey] = useState('');
  const [paying, setPaying] = useState<SplitResponse | null>(null);
  const [batch, setBatch] = useState<{ ids: string[]; balance?: string } | null>(null);
  const [preparing, setPreparing] = useState(false);

  const { period, ...rest } = params.query;
  const range = periodRange(String(period ?? ''));
  const query = { ...rest, from: range.from, to: range.to };
  const list = useSplitsPage(query);

  // A seleção vale para o filtro atual: mudar filtros limpa a seleção.
  const filterKey = JSON.stringify({ ...params.filters });
  if (filterKey !== selectionKey) {
    setSelectionKey(filterKey);
    if (selected.size > 0) setSelected(new Set());
  }

  const partnerId = params.filters.partnerId;
  const partner = useResourceDetail<PartnerResponse>(RESOURCES.partners, partnerId || null);
  const beneficiaryName = partnerId ? partner.data?.name : undefined;

  const payBalance = async () => {
    if (!partnerId) return;
    setPreparing(true);
    try {
      const { ids, totals } = await loadPayableBatch(partnerId);
      if (ids.length === 0) {
        toast.info('Nada liberado para pagar a este beneficiário.');
        return;
      }
      // Mais de 200 liberados: paga os 200 mais antigos e o total sai da API no fim.
      setBatch({
        ids: ids.slice(0, BATCH_LIMIT),
        balance: ids.length <= BATCH_LIMIT ? totals?.balance : undefined,
      });
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setPreparing(false);
    }
  };

  const columns = splitColumns({ withPartner: !partnerId });
  const totals = list.data?.totals;
  const hasBalance = !!totals && Number(totals.balance) > 0;

  return (
    <>
      <SplitTotalsStrip
        totals={totals}
        title={beneficiaryName ? `Totais · ${beneficiaryName}` : 'Totais do filtro'}
      />

      <FilterBar
        leading={
          <AsyncSelect
            value={partnerId}
            selected={
              partner.data ? { value: partner.data.id, label: partner.data.name } : undefined
            }
            onChange={(option) => params.setFilter('partnerId', option?.value ?? '')}
            loadOptions={loadBeneficiaries}
            queryKey={[RESOURCES.partners, 'select', 'beneficiary']}
            aria-label="Beneficiário"
            placeholder="Todos os beneficiários"
            searchPlaceholder="Buscar agente ou produtor"
          />
        }
        filters={[
          {
            name: 'partnerKind',
            label: 'Papel',
            allLabel: 'Todos os papéis',
            options: PARTNER_KIND_OPTIONS,
            value: params.filters.partnerKind,
            onChange: (v) => params.setFilter('partnerKind', v),
          },
          {
            name: 'status',
            label: 'Status',
            allLabel: 'Todos os status',
            options: SPLIT_STATUS_OPTIONS,
            value: params.filters.status,
            onChange: (v) => params.setFilter('status', v),
          },
          {
            name: 'kind',
            label: 'Tipo',
            allLabel: 'Todos os tipos',
            options: COMMISSION_KIND_OPTIONS,
            value: params.filters.kind,
            onChange: (v) => params.setFilter('kind', v),
          },
          {
            name: 'period',
            label: 'Competência',
            allLabel: 'Todo o período',
            options: PERIOD_OPTIONS,
            value: params.filters.period,
            onChange: (v) => params.setFilter('period', v),
          },
        ]}
        hasActiveFilters={params.hasActiveFilters}
        onClear={params.clear}
      />

      {canPay && (partnerId || selected.size > 0) && (
        <div className="mb-6 flex flex-col gap-3 rounded-panel border border-emerald-500/20 bg-emerald-50/60 p-4 sm:flex-row sm:items-center sm:justify-between md:px-6">
          <p className="text-sm text-forest-800">
            {selected.size > 0 ? (
              <>
                <span className="font-mono font-medium text-forest-950">{selected.size}</span>{' '}
                {selected.size === 1 ? 'repasse selecionado' : 'repasses selecionados'}. Todos
                precisam ser do mesmo beneficiário.
              </>
            ) : (
              <>
                Pague de uma vez tudo o que está liberado para{' '}
                <b className="font-medium text-forest-950">{beneficiaryName ?? 'o beneficiário'}</b>
                , descontando os estornos.
              </>
            )}
          </p>
          <div className="flex flex-wrap gap-2">
            {selected.size > 0 && (
              <>
                <Button variant="ghost" size="sm" onClick={() => setSelected(new Set())}>
                  Limpar seleção
                </Button>
                <Button
                  variant="dark"
                  size="sm"
                  icon="lucide:check-check"
                  onClick={() => setBatch({ ids: [...selected] })}
                >
                  Pagar selecionados
                </Button>
              </>
            )}
            {selected.size === 0 && partnerId && (
              <Button
                variant="dark"
                size="sm"
                icon="lucide:check-check"
                loading={preparing}
                disabled={!hasBalance}
                onClick={payBalance}
              >
                Pagar saldo liberado
              </Button>
            )}
          </div>
        </div>
      )}

      <DataTable
        label="Repasses"
        columns={columns}
        page={list.data}
        loading={list.isFetching}
        error={list.error}
        onRetry={() => list.refetch()}
        getRowId={(s) => s.id}
        selection={canPay ? { selected, onChange: setSelected } : undefined}
        rowActions={
          canPay
            ? (s) =>
                isPayable(s) ? (
                  <RowAction
                    icon="lucide:banknote"
                    label={
                      s.kind === 'REVERSAL'
                        ? `Descontar o estorno de ${s.partner.name}`
                        : `Pagar o repasse de ${s.partner.name}`
                    }
                    onClick={() => setPaying(s)}
                  />
                ) : null
            : undefined
        }
        sort={params.sort}
        onSortChange={params.setSort}
        onPageChange={params.setPage}
        empty={
          params.hasActiveFilters ? (
            <EmptyState
              icon="lucide:search"
              title="Nenhum repasse encontrado"
              description="Ajuste os filtros ou limpe-os para ver todos."
            />
          ) : (
            <EmptyState
              icon="lucide:banknote"
              title="Nenhum repasse ainda"
              description="Os repasses de agentes e produtores nascem junto com a comissão da parcela paga."
            />
          )
        }
      />

      {paying && <PaySplitDialog split={paying} onClose={() => setPaying(null)} />}
      {batch && (
        <PayBatchDialog
          ids={batch.ids}
          balance={batch.balance}
          beneficiary={beneficiaryName}
          onPaid={() => setSelected(new Set())}
          onClose={() => setBatch(null)}
        />
      )}
    </>
  );
}
