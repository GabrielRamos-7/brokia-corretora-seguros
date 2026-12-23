'use client';

// Detalhe da proposta (PRD, seção 12.3): linha do tempo de status, ações permitidas, botão
// "Gerar apólice", itens e coberturas e anexos. O resumo com IA chega na sprint de IA.
import Link from 'next/link';
import { useParams, usePathname, useRouter, useSearchParams } from 'next/navigation';
import { PAYMENT_METHOD_LABELS, type ProposalResponse } from '@brokia/shared';
import { AiSummaryCard } from '@/components/ai/ai-summary-card';
import { AttachmentsPanel } from '@/components/domain/attachments-panel';
import { itemFromResponse } from '@/components/domain/proposals/item-view';
import { ProposalItemsCard } from '@/components/domain/proposals/proposal-items-card';
import { ProposalStatusBadge } from '@/components/domain/status-badge';
import { StatusTimeline } from '@/components/domain/status-timeline';
import { BackLink, DetailError, DetailSkeleton } from '@/components/layout/detail-states';
import { PageHeader } from '@/components/layout/page-header';
import { ButtonLink } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { DetailList } from '@/components/ui/detail-list';
import { Icon } from '@/components/ui/icon';
import { TabPanel, Tabs } from '@/components/ui/tabs';
import { usePermissions } from '@/hooks/use-permissions';
import { useResourceDetail } from '@/hooks/use-resource';
import { formatDateOnly, formatMoney, formatPercent, formatTerm } from '@/lib/format';
import { RESOURCES } from '@/lib/query-client';
import { ProposalActions } from './proposal-actions';
import { proposalTimeline } from './proposal-timeline';

type Tab = 'summary' | 'items' | 'attachments';
const TABS: Tab[] = ['summary', 'items', 'attachments'];
const TAB_ID = 'proposal';

function Callout({
  tone,
  icon,
  children,
}: {
  tone: 'success' | 'danger' | 'warning';
  icon: 'lucide:circle-check' | 'lucide:circle-alert' | 'lucide:triangle-alert';
  children: React.ReactNode;
}) {
  const tones = {
    success: 'border-emerald-500/20 bg-emerald-50 text-emerald-900 [&_svg]:text-emerald-600',
    danger: 'border-danger-200 bg-danger-50 text-danger-700 [&_svg]:text-danger-600',
    warning: 'border-warning-200 bg-warning-50 text-warning-800 [&_svg]:text-warning-600',
  };
  return (
    <div className={`mb-6 flex items-start gap-3 rounded-2xl border p-4 text-sm ${tones[tone]}`}>
      <Icon name={icon} size={18} className="mt-0.5 shrink-0" />
      <div className="min-w-0 flex-1 leading-relaxed">{children}</div>
    </div>
  );
}

function SummaryTab({ proposal: p }: { proposal: ProposalResponse }) {
  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <div className="flex min-w-0 flex-col gap-6">
        <AiSummaryCard resource={RESOURCES.proposals} id={p.id} subject="da proposta" />
        <Card>
          <CardHeader title="Dados da proposta" />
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
              { label: 'Válida até', value: formatDateOnly(p.validUntil), mono: true },
              { label: 'Nº na seguradora', value: p.insurerProposalNumber, mono: true },
              { label: 'Produtor', value: p.producer?.name ?? 'Direto da corretora' },
              { label: 'Agente', value: p.agent?.name },
              { label: 'Forma de pagamento', value: PAYMENT_METHOD_LABELS[p.paymentMethod] },
            ]}
          />
        </Card>
        <Card>
          <CardHeader
            title="Valores"
            description="IOF e prêmio total calculados pelo sistema na última gravação."
          />
          <DetailList
            columns={3}
            items={[
              { label: 'Prêmio líquido', value: formatMoney(p.netPremium), mono: true },
              { label: 'Custo de apólice', value: formatMoney(p.policyFee), mono: true },
              { label: 'IOF', value: formatMoney(p.iofAmount), mono: true },
              {
                label: 'Prêmio total',
                value: (
                  <span className="font-display text-2xl font-light tracking-tight">
                    {formatMoney(p.totalPremium)}
                  </span>
                ),
              },
              {
                label: 'Parcelas',
                value:
                  p.installmentsCount === 1 ? 'À vista' : `${p.installmentsCount} parcelas mensais`,
              },
              { label: '1º vencimento', value: formatDateOnly(p.firstDueDate), mono: true },
            ]}
          />
        </Card>
        <Card>
          <CardHeader title="Comissão e repasses" />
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
        {p.notes && (
          <Card>
            <CardHeader title="Observações" />
            <p className="text-sm leading-relaxed whitespace-pre-line text-forest-800">{p.notes}</p>
          </Card>
        )}
      </div>
      <Card className="lg:sticky lg:top-24">
        <CardHeader title="Andamento" />
        <StatusTimeline label="Andamento da proposta" steps={proposalTimeline(p)} />
      </Card>
    </div>
  );
}

export function ProposalDetail() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { can } = usePermissions();
  const proposal = useResourceDetail<ProposalResponse>(RESOURCES.proposals, id);
  const requested = searchParams.get('tab') as Tab | null;
  const tab: Tab = requested && TABS.includes(requested) ? requested : 'summary';

  const setTab = (next: Tab) => {
    router.replace(next === 'summary' ? pathname : `${pathname}?tab=${next}`, { scroll: false });
  };

  if (proposal.isPending) return <DetailSkeleton />;
  if (proposal.isError) {
    return (
      <DetailError
        error={proposal.error}
        backHref="/proposals"
        backLabel="Voltar às propostas"
        onRetry={() => proposal.refetch()}
      />
    );
  }
  const p = proposal.data;
  const canEdit = p.status === 'DRAFT' && can('proposal', 'update');

  return (
    <div className="animate-rise">
      <BackLink href="/proposals">Propostas</BackLink>
      <PageHeader
        eyebrow="Proposta"
        title={<span className="font-mono tracking-tight">{p.number}</span>}
        description={
          <span className="flex flex-wrap items-center gap-3">
            <Link
              href={`/clients/${p.client.id}`}
              className="text-base text-forest-800 hover:text-emerald-700"
            >
              {p.client.name}
            </Link>
            <ProposalStatusBadge status={p.status} />
            <span className="text-base text-forest-700">
              {p.insurer.name} · {p.line.name}
            </span>
          </span>
        }
        actions={<ProposalActions proposal={p} />}
      />

      {p.status === 'APPROVED' && can('policy', 'create') && (
        <Callout tone="success" icon="lucide:circle-check">
          Proposta aprovada pela seguradora. Use <b>Gerar apólice</b> com o número e a data de
          emissão do documento para criar a apólice e as parcelas.
        </Callout>
      )}
      {p.status === 'REJECTED' && p.rejectionReason && (
        <Callout tone="danger" icon="lucide:circle-alert">
          <b>Recusada:</b> {p.rejectionReason}
        </Callout>
      )}
      {p.status === 'CANCELLED' && p.cancellationReason && (
        <Callout tone="danger" icon="lucide:circle-alert">
          <b>Cancelada:</b> {p.cancellationReason}
        </Callout>
      )}
      {p.status === 'DRAFT' && p.items.length === 0 && (
        <Callout tone="warning" icon="lucide:triangle-alert">
          Adicione ao menos um item com coberturas para poder enviar a proposta à seguradora.
        </Callout>
      )}

      <Tabs<Tab>
        idPrefix={TAB_ID}
        label="Seções da proposta"
        value={tab}
        onChange={setTab}
        items={[
          { value: 'summary', label: 'Resumo' },
          { value: 'items', label: 'Itens e coberturas', count: p.items.length },
          { value: 'attachments', label: 'Anexos' },
        ]}
        className="mb-6"
      />

      <TabPanel idPrefix={TAB_ID} value={tab}>
        {tab === 'summary' && <SummaryTab proposal={p} />}
        {tab === 'items' && (
          <ProposalItemsCard
            items={p.items.map(itemFromResponse)}
            description="Itens cobertos do cliente e as coberturas escolhidas do ramo."
            headerActions={
              canEdit && (
                <ButtonLink
                  href={`/proposals/${p.id}/edit`}
                  variant="secondary"
                  size="sm"
                  icon="lucide:pencil"
                >
                  Editar itens
                </ButtonLink>
              )
            }
            emptyAction={
              canEdit && (
                <ButtonLink href={`/proposals/${p.id}/edit`} variant="secondary" icon="lucide:plus">
                  Adicionar itens
                </ButtonLink>
              )
            }
          />
        )}
        {tab === 'attachments' && (
          <AttachmentsPanel
            ownerType="PROPOSAL"
            ownerId={p.id}
            canUpload={can('proposal', 'update')}
            description="Cotação, proposta assinada e documentos do cliente para a seguradora."
          />
        )}
      </TabPanel>
    </div>
  );
}
