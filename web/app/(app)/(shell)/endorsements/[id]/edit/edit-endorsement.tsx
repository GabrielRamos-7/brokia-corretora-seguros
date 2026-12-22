'use client';

// Edição do endosso em rascunho (PRD, seção 8.9: só DRAFT). Tipo e apólice ficam fixos.
import { useParams } from 'next/navigation';
import type { EndorsementResponse, PolicyResponse } from '@brokia/shared';
import { BackLink, DetailError, DetailSkeleton, NoAccess } from '@/components/layout/detail-states';
import { PageHeader } from '@/components/layout/page-header';
import { ButtonLink } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { usePermissions } from '@/hooks/use-permissions';
import { useResourceDetail } from '@/hooks/use-resource';
import { RESOURCES } from '@/lib/query-client';
import { EndorsementForm } from '../../endorsement-form';

export function EditEndorsement() {
  const { id } = useParams<{ id: string }>();
  const { can } = usePermissions();
  const endorsement = useResourceDetail<EndorsementResponse>(RESOURCES.endorsements, id);
  const policy = useResourceDetail<PolicyResponse>(RESOURCES.policies, endorsement.data?.policy.id);

  if (!can('endorsement', 'update')) return <NoAccess />;
  if (endorsement.isError || policy.isError) {
    return (
      <DetailError
        error={endorsement.error ?? policy.error}
        backHref="/endorsements"
        backLabel="Voltar aos endossos"
        onRetry={() => (endorsement.isError ? endorsement.refetch() : policy.refetch())}
      />
    );
  }
  if (endorsement.isPending || policy.isPending) return <DetailSkeleton />;

  const e = endorsement.data;
  const detailHref = `/endorsements/${e.id}`;
  return (
    <div className="animate-rise">
      <BackLink href={detailHref}>Endosso nº {e.number}</BackLink>
      <PageHeader
        eyebrow={`Apólice ${e.policy.policyNumber}`}
        title={
          <>
            Editar <span className="text-forest-800">endosso nº {e.number}</span>
          </>
        }
        description="Só rascunhos podem ser editados. A API revalida tudo ao salvar."
      />
      {e.status !== 'DRAFT' ? (
        <EmptyState
          icon="lucide:lock"
          title="Este endosso não é mais um rascunho"
          description="Depois de solicitado, emitido, recusado ou cancelado, o endosso não muda."
          action={
            <ButtonLink href={detailHref} variant="secondary" icon="lucide:arrow-left">
              Voltar ao endosso
            </ButtonLink>
          }
        />
      ) : (
        <EndorsementForm policy={policy.data} endorsement={e} />
      )}
    </div>
  );
}
