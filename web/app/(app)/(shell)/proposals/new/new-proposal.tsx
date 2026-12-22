'use client';

// Nova proposta (jornada J3). Com `?clientId=` (botão da ficha do cliente) o cliente e o produtor
// responsável já vêm preenchidos. Com `?dealId=` (botão "Criar proposta" da negociação, jornada
// J7) cliente, ramo, seguradora e produtor vêm da negociação e a proposta nasce ligada a ela.
import { useSearchParams } from 'next/navigation';
import type { ClientResponse, DealResponse } from '@brokia/shared';
import { Callout } from '@/components/layout/auth-shell';
import { BackLink, DetailSkeleton, NoAccess } from '@/components/layout/detail-states';
import { PageHeader } from '@/components/layout/page-header';
import { usePermissions } from '@/hooks/use-permissions';
import { useResourceDetail } from '@/hooks/use-resource';
import { RESOURCES } from '@/lib/query-client';
import { ProposalForm } from '../proposal-form';

export function NewProposal() {
  const { can } = usePermissions();
  const searchParams = useSearchParams();
  const dealId = searchParams.get('dealId');
  const deal = useResourceDetail<DealResponse>(RESOURCES.deals, dealId);
  // Negociação aberta, sem proposta e com cliente: só assim a API aceita o vínculo.
  const usableDeal =
    deal.data && deal.data.status === 'OPEN' && !deal.data.proposal && deal.data.client
      ? deal.data
      : null;
  const clientId = dealId ? (usableDeal?.client?.id ?? null) : searchParams.get('clientId');
  const client = useResourceDetail<ClientResponse>(RESOURCES.clients, clientId);

  if (!can('proposal', 'create')) return <NoAccess />;
  if ((dealId && deal.isPending) || (clientId && client.isPending)) return <DetailSkeleton />;

  // Cliente inativo ou fora do alcance: começa sem cliente (a escolha é refeita no formulário).
  const initialClient = client.data?.status === 'ACTIVE' ? client.data : null;
  const fromDeal = usableDeal && initialClient ? usableDeal : null;
  const back = fromDeal
    ? { href: `/crm/deals/${fromDeal.id}`, label: fromDeal.title }
    : initialClient
      ? { href: `/clients/${initialClient.id}`, label: initialClient.name }
      : { href: '/proposals', label: 'Propostas' };

  return (
    <div className="animate-rise">
      <BackLink href={back.href}>{back.label}</BackLink>
      <PageHeader
        eyebrow="Comercial"
        title={
          <>
            Nova <span className="text-forest-800">proposta</span>
          </>
        }
        description="Salve como rascunho e envie à seguradora quando os itens estiverem completos."
      />
      {fromDeal && (
        <Callout tone="success" className="mb-6">
          Proposta da negociação <b>{fromDeal.title}</b>. Quando a apólice for gerada, a negociação
          vai sozinha para a etapa de ganho.
        </Callout>
      )}
      {dealId && !fromDeal && (
        <Callout tone="warning" className="mb-6">
          A negociação não pode receber proposta (já tem uma, está encerrada ou não tem cliente
          ativo). A proposta será criada sem vínculo com ela.
        </Callout>
      )}
      <ProposalForm initialClient={initialClient} deal={fromDeal} />
    </div>
  );
}
