'use client';

// Nova proposta (jornada J3). Com `?clientId=` (botão da ficha do cliente) o cliente e o produtor
// responsável já vêm preenchidos.
import { useSearchParams } from 'next/navigation';
import type { ClientResponse } from '@brokia/shared';
import { BackLink, DetailSkeleton, NoAccess } from '@/components/layout/detail-states';
import { PageHeader } from '@/components/layout/page-header';
import { usePermissions } from '@/hooks/use-permissions';
import { useResourceDetail } from '@/hooks/use-resource';
import { RESOURCES } from '@/lib/query-client';
import { ProposalForm } from '../proposal-form';

export function NewProposal() {
  const { can } = usePermissions();
  const clientId = useSearchParams().get('clientId');
  const client = useResourceDetail<ClientResponse>(RESOURCES.clients, clientId);

  if (!can('proposal', 'create')) return <NoAccess />;
  if (clientId && client.isPending) return <DetailSkeleton />;

  // Cliente inativo ou fora do alcance: começa sem cliente (a escolha é refeita no formulário).
  const initialClient = client.data?.status === 'ACTIVE' ? client.data : null;
  const backHref = initialClient ? `/clients/${initialClient.id}` : '/proposals';

  return (
    <div className="animate-rise">
      <BackLink href={backHref}>{initialClient ? initialClient.name : 'Propostas'}</BackLink>
      <PageHeader
        eyebrow="Comercial"
        title={
          <>
            Nova <span className="text-forest-800">proposta</span>
          </>
        }
        description="Salve como rascunho e envie à seguradora quando os itens estiverem completos."
      />
      <ProposalForm initialClient={initialClient} />
    </div>
  );
}
