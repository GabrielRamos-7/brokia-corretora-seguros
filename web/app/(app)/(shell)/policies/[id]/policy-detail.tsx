'use client';

// Detalhe da apólice (PRD, seção 12.3): Resumo, Itens e coberturas, Parcelas (pagar e desfazer),
// Endossos, Sinistros, Comissões, Renovação e Anexos, com as ações de novo endosso, abrir sinistro
// e cancelar. O resumo IA chega com o próprio módulo.
import Link from 'next/link';
import { useParams, usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { PAYMENT_METHOD_LABELS, RENEWAL_STATUS_LABELS, type PolicyResponse } from '@brokia/shared';
import { AiSummaryCard } from '@/components/ai/ai-summary-card';
import { AttachmentsPanel } from '@/components/domain/attachments-panel';
import {
  PolicyClaimsTable,
  PolicyEndorsementsTable,
} from '@/components/domain/post-sale/post-sale-tables';
import type { ItemView } from '@/components/domain/proposals/item-view';
import { ProposalItemsCard } from '@/components/domain/proposals/proposal-items-card';
import { PolicyStatusBadge } from '@/components/domain/status-badge';
import { BackLink, DetailError, DetailSkeleton } from '@/components/layout/detail-states';
import { PageHeader } from '@/components/layout/page-header';
import { Badge } from '@/components/ui/badge';
import { Button, ButtonLink } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { DetailList } from '@/components/ui/detail-list';
import { Icon } from '@/components/ui/icon';
import { TabPanel, Tabs } from '@/components/ui/tabs';
import { usePermissions } from '@/hooks/use-permissions';
import { useResourceDetail } from '@/hooks/use-resource';
import {
  formatDate,
  formatDateOnly,
  formatMoney,
  formatPercent,
  formatTerm,
  todayDateOnly,
} from '@/lib/format';
import { RESOURCES } from '@/lib/query-client';
import { canSeePolicyCommissions, PolicyCommissionsTab } from './commissions-tab';
import { InstallmentsTab, useInstallments } from './installments-tab';
import { CancelPolicyDialog, PolicyNotesDialog } from './policy-dialogs';
import { RenewalTab } from './renewal-tab';

type Tab =
  | 'summary'
  | 'items'
  | 'installments'
  | 'endorsements'
  | 'claims'
  | 'commissions'
  | 'renewal'
  | 'attachments';
const TABS: Tab[] = [
  'summary',
  'items',
  'installments',
  'endorsements',
  'claims',
  'commissions',
  'renewal',
  'attachments',
];
const TAB_ID = 'policy';

function policyItems(policy: PolicyResponse): ItemView[] {
  return policy.items.map((item) => ({
    key: item.id,
    id: item.id,
    coveredItem: item.coveredItem,
    coverages: item.coverages,
    notes: null,
  }));
}

/** Painel escuro do resumo: prêmio total, parcelas por status e datas. */
function Highlights({ policy }: { policy: PolicyResponse }) {
  const installments = useInstallments(policy.id);
  const rows = installments.data ?? [];
  const stats = [
    { label: 'Pagas', value: rows.filter((r) => r.status === 'PAID').length },
    { label: 'Pendentes', value: rows.filter((r) => r.status === 'PENDING').length },
    { label: 'Vencidas', value: rows.filter((r) => r.status === 'OVERDUE').length },
    { label: 'Canceladas', value: rows.filter((r) => r.status === 'CANCELLED').length },
  ];
  return (
    <aside className="relative overflow-hidden rounded-panel bg-forest-950 p-8 text-white lg:sticky lg:top-24">
      <div aria-hidden className="bg-grid-dark pointer-events-none absolute inset-0 opacity-60" />
      <div
        aria-hidden
        className="pointer-events-none absolute -top-24 -right-16 size-72 rounded-full bg-emerald-500/15 blur-[90px]"
      />
      <div className="relative flex flex-col gap-6">
        <div>
          <p className="text-[10px] font-semibold tracking-widest text-forest-300 uppercase">
            Prêmio total
          </p>
          <p className="mt-1 font-display text-4xl font-light tracking-tight">
            {formatMoney(policy.totalPremium)}
          </p>
          <p className="mt-1 text-sm text-forest-200">
            {policy.installmentsCount === 1 ? 'À vista' : `${policy.installmentsCount} parcelas`} ·{' '}
            {PAYMENT_METHOD_LABELS[policy.paymentMethod]}
          </p>
        </div>
        <ul className="grid grid-cols-2 gap-3 border-t border-white/10 pt-6">
          {stats.map((stat) => (
            <li
              key={stat.label}
              className="rounded-xl border border-white/5 bg-white/5 px-3 py-2.5"
            >
              <span className="block font-display text-2xl font-light">
                {installments.isPending ? '—' : stat.value}
              </span>
              <span className="text-[10px] font-medium tracking-wider text-forest-200 uppercase">
                {stat.label}
              </span>
            </li>
          ))}
        </ul>
        <dl className="grid grid-cols-2 gap-3 border-t border-white/10 pt-6 text-sm">
          <div>
            <dt className="text-[10px] font-semibold tracking-widest text-forest-300 uppercase">
              Emitida em
            </dt>
            <dd className="mt-1 font-mono">{formatDateOnly(policy.issueDate)}</dd>
          </div>
          <div>
            <dt className="text-[10px] font-semibold tracking-widest text-forest-300 uppercase">
              Registrada em
            </dt>
            <dd className="mt-1 font-mono">{formatDate(policy.createdAt)}</dd>
          </div>
        </dl>
      </div>
    </aside>
  );
}

function SummaryTab({
  policy: p,
  canEditNotes,
  onEditNotes,
}: {
  policy: PolicyResponse;
  canEditNotes: boolean;
  onEditNotes: () => void;
}) {
  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <div className="flex min-w-0 flex-col gap-6">
        <AiSummaryCard resource={RESOURCES.policies} id={p.id} subject="da apólice" />
        <Card>
          <CardHeader title="Dados da apólice" />
          <DetailList
            columns={3}
            items={[
              {
                label: 'Cliente',
                value: (
                  <Link
                    href={`/clients/${p.client.id}`}
                    className="text-emerald-700 hover:underline"
                  >
                    {p.client.name}
                  </Link>
                ),
              },
              { label: 'Seguradora', value: p.insurer.name },
              { label: 'Ramo', value: `${p.line.name} (${p.line.code})` },
              { label: 'Vigência', value: formatTerm(p.startDate, p.endDate), mono: true },
              { label: 'Emissão', value: formatDateOnly(p.issueDate), mono: true },
              {
                label: 'Proposta de origem',
                value: (
                  <Link
                    href={`/proposals/${p.proposal.id}`}
                    className="font-mono text-emerald-700 hover:underline"
                  >
                    {p.proposal.number}
                  </Link>
                ),
              },
              { label: 'Produtor', value: p.producer?.name ?? 'Direto da corretora' },
              { label: 'Agente', value: p.agent?.name },
              { label: 'Forma de pagamento', value: PAYMENT_METHOD_LABELS[p.paymentMethod] },
            ]}
          />
        </Card>
        <Card>
          <CardHeader
            title="Valores"
            description="O prêmio líquido atual inclui os endossos emitidos."
          />
          <DetailList
            columns={3}
            items={[
              { label: 'Prêmio líquido', value: formatMoney(p.netPremium), mono: true },
              {
                label: 'Prêmio líquido atual',
                value: formatMoney(p.currentNetPremium),
                mono: true,
              },
              { label: 'Custo de apólice', value: formatMoney(p.policyFee), mono: true },
              { label: 'IOF', value: formatMoney(p.iofAmount), mono: true },
              { label: 'Prêmio total', value: formatMoney(p.totalPremium), mono: true },
              {
                label: 'Parcelas',
                value: p.installmentsCount === 1 ? 'À vista' : `${p.installmentsCount} mensais`,
              },
            ]}
          />
        </Card>
        <Card>
          <CardHeader
            title="Comissão e repasses"
            description="Congelados na emissão: mudanças nos cadastros não alteram esta apólice."
          />
          <DetailList
            columns={3}
            items={[
              {
                label: 'Comissão da corretora',
                value: formatPercent(p.commissionRatePercent),
                mono: true,
              },
              { label: 'Repasse do agente', value: formatPercent(p.agentSharePercent), mono: true },
              {
                label: 'Repasse do produtor',
                value: formatPercent(p.producerSharePercent),
                mono: true,
              },
            ]}
          />
        </Card>
        {(p.renewal || p.previousPolicy) && (
          <Card>
            <CardHeader title="Renovação" />
            <DetailList
              items={[
                ...(p.previousPolicy
                  ? [
                      {
                        label: 'Renova a apólice',
                        value: (
                          <Link
                            href={`/policies/${p.previousPolicy.id}`}
                            className="font-mono text-emerald-700 hover:underline"
                          >
                            {p.previousPolicy.policyNumber}
                          </Link>
                        ),
                      },
                    ]
                  : []),
                ...(p.renewal
                  ? [
                      {
                        label: 'Renovação desta apólice',
                        value: (
                          <Link
                            href={`/renewals/${p.renewal.id}`}
                            className="text-emerald-700 hover:underline"
                          >
                            {RENEWAL_STATUS_LABELS[p.renewal.status]} · vence em{' '}
                            {formatDateOnly(p.renewal.dueDate)}
                          </Link>
                        ),
                      },
                      {
                        label: 'Nova apólice',
                        value: p.renewal.newPolicy && (
                          <Link
                            href={`/policies/${p.renewal.newPolicy.id}`}
                            className="font-mono text-emerald-700 hover:underline"
                          >
                            {p.renewal.newPolicy.policyNumber}
                          </Link>
                        ),
                      },
                    ]
                  : []),
              ]}
            />
          </Card>
        )}
        <Card>
          <CardHeader
            title="Observações"
            actions={
              canEditNotes && (
                <Button variant="ghost" size="sm" icon="lucide:pencil" onClick={onEditNotes}>
                  Editar
                </Button>
              )
            }
          />
          {p.notes ? (
            <p className="text-sm leading-relaxed whitespace-pre-line text-forest-800">{p.notes}</p>
          ) : (
            <p className="text-sm text-forest-600">Sem observações.</p>
          )}
        </Card>
      </div>
      <Highlights policy={p} />
    </div>
  );
}

export function PolicyDetail() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { can } = usePermissions();
  const [dialog, setDialog] = useState<'cancel' | 'notes' | null>(null);
  const policy = useResourceDetail<PolicyResponse>(RESOURCES.policies, id);
  const showCommissions = canSeePolicyCommissions(can);
  const requested = searchParams.get('tab') as Tab | null;
  const tab: Tab =
    requested && TABS.includes(requested) && (requested !== 'commissions' || showCommissions)
      ? requested
      : 'summary';

  const setTab = (next: Tab) => {
    router.replace(next === 'summary' ? pathname : `${pathname}?tab=${next}`, { scroll: false });
  };

  if (policy.isPending) return <DetailSkeleton />;
  if (policy.isError) {
    return (
      <DetailError
        error={policy.error}
        backHref="/policies"
        backLabel="Voltar às apólices"
        onRetry={() => policy.refetch()}
      />
    );
  }
  const p = policy.data;
  const today = todayDateOnly();
  const canCancel = p.status === 'ACTIVE' && can('policy', 'cancel');
  const activeItems = p.items.filter((item) => item.status === 'ACTIVE').length;
  const canEndorse = p.status === 'ACTIVE' && can('endorsement', 'create');
  // Sinistro vale para qualquer status com ocorrência na vigência (PRD, seção 8.10).
  const canClaim = can('claim', 'create');

  return (
    <div className="animate-rise">
      <BackLink href="/policies">Apólices</BackLink>
      <PageHeader
        eyebrow="Apólice"
        title={<span className="font-mono tracking-tight">{p.policyNumber}</span>}
        description={
          <span className="flex flex-wrap items-center gap-3">
            <Link
              href={`/clients/${p.client.id}`}
              className="text-base text-forest-800 hover:text-emerald-700"
            >
              {p.client.name}
            </Link>
            <PolicyStatusBadge status={p.status} startDate={p.startDate} today={today} />
            <span className="text-base text-forest-700">
              {p.insurer.name} · {p.line.name}
            </span>
          </span>
        }
        actions={
          <>
            {canCancel && (
              <Button
                variant="ghost"
                icon="lucide:ban"
                onClick={() => setDialog('cancel')}
                className="text-danger-700 hover:bg-danger-50 hover:text-danger-700"
              >
                Cancelar apólice
              </Button>
            )}
            {canEndorse && (
              <ButtonLink
                href={`/endorsements/new?policyId=${p.id}`}
                variant="ghost"
                icon="lucide:file-text"
              >
                Novo endosso
              </ButtonLink>
            )}
            {canClaim && (
              <ButtonLink href={`/claims/new?policyId=${p.id}`} variant="dark" icon="lucide:siren">
                Abrir sinistro
              </ButtonLink>
            )}
          </>
        }
      />

      {p.status === 'CANCELLED' && (
        <div className="mb-6 flex items-start gap-3 rounded-2xl border border-danger-200 bg-danger-50 p-4 text-sm text-danger-700">
          <Icon name="lucide:circle-alert" size={18} className="mt-0.5 shrink-0 text-danger-600" />
          <div className="leading-relaxed">
            <b>Cancelada em {formatDateOnly(p.cancellationDate)}.</b> {p.cancellationReason}
            {p.refundNetPremium && Number(p.refundNetPremium) > 0 && (
              <>
                {' '}
                Prêmio líquido restituído:{' '}
                <span className="font-mono">{formatMoney(p.refundNetPremium)}</span>.
              </>
            )}
          </div>
        </div>
      )}

      <Tabs<Tab>
        idPrefix={TAB_ID}
        label="Seções da apólice"
        value={tab}
        onChange={setTab}
        items={[
          { value: 'summary', label: 'Resumo' },
          { value: 'items', label: 'Itens e coberturas', count: activeItems },
          { value: 'installments', label: 'Parcelas', count: p.installmentsCount },
          { value: 'endorsements', label: 'Endossos' },
          { value: 'claims', label: 'Sinistros' },
          ...(showCommissions ? [{ value: 'commissions' as const, label: 'Comissões' }] : []),
          { value: 'renewal', label: 'Renovação' },
          { value: 'attachments', label: 'Anexos' },
        ]}
        className="mb-6"
      />

      <TabPanel idPrefix={TAB_ID} value={tab}>
        {tab === 'summary' && (
          <SummaryTab
            policy={p}
            canEditNotes={can('policy', 'update')}
            onEditNotes={() => setDialog('notes')}
          />
        )}
        {tab === 'items' && (
          <ProposalItemsCard
            items={policyItems(p)}
            description="Copiados da proposta na emissão; endossos incluem e excluem itens."
            emptyText="Nenhum item na apólice."
            itemBadge={(item) => {
              const source = p.items.find((i) => i.id === item.id);
              return source?.status === 'EXCLUDED' ? (
                <Badge tone="danger">Excluído em {formatDateOnly(source.excludedAt)}</Badge>
              ) : null;
            }}
          />
        )}
        {tab === 'installments' && <InstallmentsTab policy={p} />}
        {tab === 'endorsements' && (
          <PolicyEndorsementsTable policyId={p.id} canCreate={canEndorse} />
        )}
        {tab === 'claims' && <PolicyClaimsTable policyId={p.id} canCreate={canClaim} />}
        {tab === 'commissions' && <PolicyCommissionsTab policy={p} />}
        {tab === 'renewal' && <RenewalTab policy={p} />}
        {tab === 'attachments' && (
          <AttachmentsPanel
            ownerType="POLICY"
            ownerId={p.id}
            canUpload={can('policy', 'update')}
            description="Apólice emitida, boletos, comprovantes e correspondências da seguradora."
          />
        )}
      </TabPanel>

      {dialog === 'cancel' && (
        <CancelPolicyDialog open onClose={() => setDialog(null)} policy={p} />
      )}
      {dialog === 'notes' && <PolicyNotesDialog open onClose={() => setDialog(null)} policy={p} />}
    </div>
  );
}
