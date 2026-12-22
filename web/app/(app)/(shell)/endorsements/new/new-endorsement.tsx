'use client';

// Novo endosso. Com `?policyId=` (botão da apólice) a apólice já vem escolhida; pelo menu, o
// primeiro passo é escolher uma apólice vigente (PRD, seção 8.9: só apólices ACTIVE).
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import type { PolicyResponse } from '@brokia/shared';
import { PolicyStep } from '@/components/domain/post-sale/policy-step';
import { BackLink, DetailError, DetailSkeleton, NoAccess } from '@/components/layout/detail-states';
import { PageHeader } from '@/components/layout/page-header';
import { Icon } from '@/components/ui/icon';
import { usePermissions } from '@/hooks/use-permissions';
import { useResourceDetail } from '@/hooks/use-resource';
import { RESOURCES } from '@/lib/query-client';
import { EndorsementForm } from '../endorsement-form';

export function NewEndorsement() {
  const { can } = usePermissions();
  const policyId = useSearchParams().get('policyId');
  const policy = useResourceDetail<PolicyResponse>(RESOURCES.policies, policyId);

  if (!can('endorsement', 'create')) return <NoAccess />;
  if (policyId && policy.isPending) return <DetailSkeleton />;
  if (policyId && policy.isError) {
    return (
      <DetailError
        error={policy.error}
        backHref="/endorsements"
        backLabel="Voltar aos endossos"
        onRetry={() => policy.refetch()}
      />
    );
  }

  const p = policy.data;
  return (
    <div className="animate-rise">
      <BackLink href={p ? `/policies/${p.id}?tab=endorsements` : '/endorsements'}>
        {p ? <span className="font-mono">{p.policyNumber}</span> : 'Endossos'}
      </BackLink>
      <PageHeader
        eyebrow="Pós-venda"
        title={
          <>
            Novo <span className="text-forest-800">endosso</span>
          </>
        }
        description="Salve como rascunho, solicite à seguradora e emita quando o documento chegar."
      />
      {!p ? (
        <PolicyStep
          description="Endossos só são registrados em apólices vigentes."
          statuses={['ACTIVE']}
          unavailable="Não está vigente"
        />
      ) : p.status !== 'ACTIVE' ? (
        <div className="flex max-w-2xl items-start gap-3 rounded-2xl border border-warning-200 bg-warning-50 p-4 text-sm text-warning-800">
          <Icon
            name="lucide:triangle-alert"
            size={18}
            className="mt-0.5 shrink-0 text-warning-600"
          />
          <div className="leading-relaxed">
            Só apólices vigentes recebem endossos. A apólice{' '}
            <Link href={`/policies/${p.id}`} className="font-mono font-medium underline">
              {p.policyNumber}
            </Link>{' '}
            não está vigente.
          </div>
        </div>
      ) : (
        <EndorsementForm policy={p} />
      )}
    </div>
  );
}
