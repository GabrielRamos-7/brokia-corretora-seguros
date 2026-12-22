'use client';

// Edição da proposta: só rascunhos (PRD, seção 8.7.1). Fora de DRAFT a tela explica e volta ao
// detalhe (a API responderia 409).
import { useParams } from 'next/navigation';
import type { ProposalResponse } from '@brokia/shared';
import { BackLink, DetailError, DetailSkeleton, NoAccess } from '@/components/layout/detail-states';
import { PageHeader } from '@/components/layout/page-header';
import { ButtonLink } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { usePermissions } from '@/hooks/use-permissions';
import { useResourceDetail } from '@/hooks/use-resource';
import { RESOURCES } from '@/lib/query-client';
import { ProposalForm } from '../../proposal-form';

export function EditProposal() {
  const { id } = useParams<{ id: string }>();
  const { can } = usePermissions();
  const proposal = useResourceDetail<ProposalResponse>(RESOURCES.proposals, id);

  if (!can('proposal', 'update')) return <NoAccess />;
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

  return (
    <div className="animate-rise">
      <BackLink href={`/proposals/${p.id}`}>Proposta {p.number}</BackLink>
      <PageHeader
        eyebrow="Rascunho"
        title={
          <>
            Editar <span className="font-mono text-forest-800">{p.number}</span>
          </>
        }
        description={`${p.client.name} · ${p.insurer.name} · ${p.line.name}`}
      />
      {p.status === 'DRAFT' ? (
        <ProposalForm proposal={p} />
      ) : (
        <Card padding="none">
          <EmptyState
            icon="lucide:lock"
            title="Esta proposta não pode mais ser editada"
            description="Só propostas em rascunho são editáveis. Para mudar os dados, duplique a proposta e envie a nova versão."
            action={
              <ButtonLink href={`/proposals/${p.id}`} variant="dark" icon="lucide:arrow-left">
                Voltar à proposta
              </ButtonLink>
            }
          />
        </Card>
      )}
    </div>
  );
}
