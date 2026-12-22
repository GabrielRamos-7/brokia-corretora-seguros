'use client';

// Aba "Renovação" da apólice (PRD, seções 8.11 e 12.3): a renovação desta apólice (status, prazo,
// responsável, proposta e nova apólice) e, quando ela mesma veio de uma renovação, a apólice que
// ela renovou. Sem renovação, apólice vigente ou vencida pode ganhar uma na hora (POST
// /policies/:id/renewal); a varredura diária cria as dos próximos 60 dias sozinha.
import { useMutation, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { PolicyResponse, RenewalResponse } from '@brokia/shared';
import { DueChip } from '@/components/domain/post-sale/renewal-dialogs';
import { ProposalStatusBadge, RenewalStatusBadge } from '@/components/domain/status-badge';
import { Button, ButtonLink } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { DetailList } from '@/components/ui/detail-list';
import { EmptyState } from '@/components/ui/empty-state';
import { Icon } from '@/components/ui/icon';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from '@/components/ui/toast';
import { usePermissions } from '@/hooks/use-permissions';
import { useResourceDetail } from '@/hooks/use-resource';
import { api } from '@/lib/api-client';
import { errorMessage } from '@/lib/api-error';
import { formatDateOnly } from '@/lib/format';
import { RESOURCES } from '@/lib/query-client';

function RenewalCard({ renewalId }: { renewalId: string }) {
  const renewal = useResourceDetail<RenewalResponse>(RESOURCES.renewals, renewalId);
  if (renewal.isPending) return <Skeleton className="h-48 rounded-panel" />;
  if (renewal.isError) {
    return (
      <Card>
        <p className="text-sm text-danger-700">{errorMessage(renewal.error)}</p>
      </Card>
    );
  }
  const r = renewal.data;
  return (
    <Card>
      <CardHeader
        title="Renovação desta apólice"
        actions={
          <ButtonLink
            href={`/renewals/${r.id}`}
            variant="dark"
            size="sm"
            iconRight="lucide:arrow-right"
          >
            Abrir renovação
          </ButtonLink>
        }
      />
      <DetailList
        columns={3}
        items={[
          {
            label: 'Status',
            value: (
              <span className="flex flex-wrap items-center gap-2">
                <RenewalStatusBadge status={r.status} />
                <DueChip renewal={r} />
              </span>
            ),
          },
          { label: 'Vencimento', value: formatDateOnly(r.dueDate), mono: true },
          { label: 'Responsável', value: r.assignedTo?.name ?? 'Sem responsável' },
          {
            label: 'Proposta de renovação',
            value: r.proposal && (
              <span className="flex flex-wrap items-center gap-2">
                <Link
                  href={`/proposals/${r.proposal.id}`}
                  className="font-mono text-emerald-700 hover:underline"
                >
                  {r.proposal.number}
                </Link>
                <ProposalStatusBadge status={r.proposal.status} />
              </span>
            ),
          },
          {
            label: 'Nova apólice',
            value: r.newPolicy && (
              <Link
                href={`/policies/${r.newPolicy.id}`}
                className="font-mono text-emerald-700 hover:underline"
              >
                {r.newPolicy.policyNumber}
              </Link>
            ),
          },
          { label: 'Motivo da perda', value: r.lostReason },
        ]}
      />
    </Card>
  );
}

export function RenewalTab({ policy }: { policy: PolicyResponse }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { can } = usePermissions();
  const canCreate =
    !policy.renewal &&
    (policy.status === 'ACTIVE' || policy.status === 'EXPIRED') &&
    can('renewal', 'create');

  const create = useMutation({
    mutationFn: () => api<RenewalResponse>(`/policies/${policy.id}/renewal`, { method: 'POST' }),
    onSuccess: async (renewal) => {
      await Promise.all(
        [RESOURCES.renewals, RESOURCES.policies].map((name) =>
          queryClient.invalidateQueries({ queryKey: [name] }),
        ),
      );
      toast.success({
        title: 'Renovação criada.',
        description: 'Atribua um responsável e inicie a proposta de renovação.',
      });
      router.push(`/renewals/${renewal.id}`);
    },
    onError: (error) => toast.error(errorMessage(error)),
  });

  return (
    <div className="flex flex-col gap-6">
      {policy.previousPolicy && (
        <div className="flex items-start gap-3 rounded-2xl border border-emerald-500/20 bg-emerald-50 p-4 text-sm text-emerald-900">
          <Icon name="lucide:repeat" size={18} className="mt-0.5 shrink-0 text-emerald-600" />
          <div className="leading-relaxed">
            Esta apólice renova a{' '}
            <Link
              href={`/policies/${policy.previousPolicy.id}?tab=renewal`}
              className="font-mono font-medium underline"
            >
              {policy.previousPolicy.policyNumber}
            </Link>
            .
          </div>
        </div>
      )}
      {policy.renewal ? (
        <RenewalCard renewalId={policy.renewal.id} />
      ) : (
        <Card>
          <EmptyState
            icon="lucide:repeat"
            title="Nenhuma renovação desta apólice"
            description={
              policy.status === 'ACTIVE'
                ? `A renovação entra na fila sozinha 60 dias antes do fim da vigência (${formatDateOnly(policy.endDate)}). Para começar antes, crie agora.`
                : policy.status === 'EXPIRED'
                  ? 'A apólice venceu sem renovação. Ainda dá para criar uma e cotar a renovação.'
                  : 'Apólices canceladas ou já renovadas não ganham uma nova renovação.'
            }
            action={
              canCreate && (
                <Button
                  variant="secondary"
                  icon="lucide:repeat"
                  loading={create.isPending}
                  onClick={() => create.mutate()}
                >
                  Criar renovação
                </Button>
              )
            }
          />
        </Card>
      )}
    </div>
  );
}
