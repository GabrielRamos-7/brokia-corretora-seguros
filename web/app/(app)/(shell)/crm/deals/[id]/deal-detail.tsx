'use client';

// Detalhe da negociação (PRD, seção 12.3): dados, etapa (mover sem o quadro, vai para o topo da
// etapa escolhida), proposta vinculada e atividades. "Criar proposta" leva ao formulário de
// proposta já ligado à negociação (`?dealId=`): ao gerar a apólice, ela vai sozinha para "ganho".
// O resumo com IA chega na sprint de IA.
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useState } from 'react';
import type { DealResponse, StageResponse } from '@brokia/shared';
import { AiSummaryCard } from '@/components/ai/ai-summary-card';
import { DealActivities } from '@/components/crm/deal-activities';
import { dealPartyName } from '@/components/crm/deal-card';
import { DealDrawer } from '@/components/crm/deal-drawer';
import { StageDot, StagePill } from '@/components/crm/stage';
import { DealStatusBadge, ProposalStatusBadge } from '@/components/domain/status-badge';
import { Callout } from '@/components/layout/auth-shell';
import { BackLink, DetailError, DetailSkeleton } from '@/components/layout/detail-states';
import { PageHeader } from '@/components/layout/page-header';
import { Button, ButtonLink } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { DetailList } from '@/components/ui/detail-list';
import { Dialog } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Icon } from '@/components/ui/icon';
import { Textarea } from '@/components/ui/textarea';
import { toast } from '@/components/ui/toast';
import { useMoveDeal, usePipeline } from '@/hooks/use-crm';
import { usePermissions } from '@/hooks/use-permissions';
import { useResourceDetail, useResourceMutation } from '@/hooks/use-resource';
import { cn } from '@/lib/cn';
import { errorMessage } from '@/lib/api-error';
import { formatDateOnly, formatDateTime, formatMoney, formatPhone } from '@/lib/format';
import { CRM_RESOURCES, RESOURCES } from '@/lib/query-client';

const MAX_LOST_REASON = 500;

/** Etapas do funil como botões: a atual marcada; clicar move a negociação para o topo da outra. */
function StageCard({ deal, stages }: { deal: DealResponse; stages: StageResponse[] }) {
  const [lostTarget, setLostTarget] = useState<StageResponse | null>(null);
  const [reason, setReason] = useState('');
  const move = useMoveDeal(null);

  const moveTo = (stage: StageResponse, lostReason?: string) =>
    move.mutate(
      {
        dealId: deal.id,
        stageId: stage.id,
        previousDealId: null,
        ...(lostReason ? { lostReason } : {}),
      },
      { onSuccess: () => toast.success(`Negociação movida para ${stage.name}.`) },
    );

  return (
    <Card>
      <CardHeader
        title="Etapa"
        description="Escolha outra etapa para mover a negociação (ela entra no topo da coluna)."
      />
      <ul className="flex flex-col gap-1.5" aria-label="Etapas do funil">
        {stages.map((stage) => {
          const current = stage.id === deal.stage.id;
          const pending = move.isPending && move.variables?.stageId === stage.id;
          return (
            <li key={stage.id}>
              <button
                type="button"
                aria-pressed={current}
                disabled={current || move.isPending}
                onClick={() => {
                  if (stage.kind === 'LOST' && deal.status !== 'LOST') {
                    setReason('');
                    setLostTarget(stage);
                  } else {
                    moveTo(stage);
                  }
                }}
                className={cn(
                  'flex w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left text-sm transition-colors',
                  current
                    ? 'border-emerald-500/30 bg-emerald-50 font-medium text-forest-950'
                    : 'border-transparent text-forest-700 hover:bg-forest-50 hover:text-forest-950 disabled:opacity-60',
                )}
              >
                <StageDot color={stage.color} />
                <span className="min-w-0 flex-1 truncate">{stage.name}</span>
                {current && <Icon name="lucide:check" size={16} className="text-emerald-600" />}
                {pending && (
                  <Icon
                    name="lucide:loader-circle"
                    size={16}
                    className="animate-spin text-forest-500"
                  />
                )}
              </button>
            </li>
          );
        })}
      </ul>

      <Dialog
        open={!!lostTarget}
        onClose={() => setLostTarget(null)}
        size="sm"
        title="Marcar como perdida"
        description={`A negociação vai para ${lostTarget?.name ?? ''}. Registre o motivo para consultar depois.`}
        footer={
          <>
            <Button variant="ghost" onClick={() => setLostTarget(null)}>
              Cancelar
            </Button>
            <Button
              variant="dark"
              icon="lucide:thumbs-down"
              onClick={() => {
                if (lostTarget) moveTo(lostTarget, reason.trim() || undefined);
                setLostTarget(null);
              }}
            >
              Marcar como perdida
            </Button>
          </>
        }
      >
        <Field label="Motivo da perda" optional hint={`${reason.length}/${MAX_LOST_REASON}`}>
          <Textarea
            rows={3}
            maxLength={MAX_LOST_REASON}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            placeholder="Ex.: preço acima da concorrência"
          />
        </Field>
      </Dialog>
    </Card>
  );
}

export function DealDetail() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { can } = usePermissions();
  const deal = useResourceDetail<DealResponse>(RESOURCES.deals, id);
  const pipeline = usePipeline();
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const remove = useResourceMutation<void, void>(
    RESOURCES.deals,
    () => ({ path: `/crm/deals/${id}`, method: 'DELETE' }),
    {
      alsoInvalidate: CRM_RESOURCES.filter((name) => name !== RESOURCES.deals),
      onSuccess: () => {
        toast.success('Negociação excluída.');
        router.push('/crm');
      },
      onError: (error) => {
        setDeleting(false);
        toast.error(errorMessage(error));
      },
    },
  );

  if (deal.isPending) return <DetailSkeleton />;
  if (deal.isError) {
    return (
      <DetailError
        error={deal.error}
        backHref="/crm"
        backLabel="Voltar ao CRM"
        onRetry={() => deal.refetch()}
      />
    );
  }
  const d = deal.data;
  const stages = pipeline.data?.stages ?? [];
  const canUpdate = can('deal', 'update');
  const canMove = can('deal', 'move');
  const canProposal = d.status === 'OPEN' && !d.proposal && !!d.client && can('proposal', 'create');
  const party = dealPartyName(d);

  return (
    <div className="animate-rise">
      <BackLink href="/crm">CRM</BackLink>
      <PageHeader
        eyebrow="Negociação"
        title={<span className="wrap-break-word">{d.title}</span>}
        description={
          <span className="flex flex-wrap items-center gap-3">
            {d.client ? (
              <Link
                href={`/clients/${d.client.id}`}
                className="text-base text-forest-800 hover:text-emerald-700"
              >
                {d.client.name}
              </Link>
            ) : (
              <span className="text-base text-forest-800">{party} · lead</span>
            )}
            <DealStatusBadge status={d.status} />
            <StagePill stage={d.stage} className="text-base" />
          </span>
        }
        actions={
          <>
            {canProposal && (
              <ButtonLink
                href={`/proposals/new?dealId=${d.id}`}
                variant="dark"
                icon="lucide:file-plus"
              >
                Criar proposta
              </ButtonLink>
            )}
            {d.proposal && (
              <ButtonLink
                href={`/proposals/${d.proposal.id}`}
                variant="secondary"
                icon="lucide:file-check"
              >
                Ver proposta
              </ButtonLink>
            )}
            {canUpdate && (
              <Button variant="secondary" icon="lucide:pencil" onClick={() => setEditing(true)}>
                Editar
              </Button>
            )}
            {can('deal', 'delete') && !d.proposal && (
              <Button variant="ghost" icon="lucide:trash-2" onClick={() => setDeleting(true)}>
                Excluir
              </Button>
            )}
          </>
        }
      />

      {d.status === 'WON' && d.wonAt && (
        <Callout tone="success" className="mb-6">
          Negociação ganha em {formatDateTime(d.wonAt)}.
        </Callout>
      )}
      {d.status === 'LOST' && (
        <Callout tone="danger" className="mb-6">
          <b>Perdida{d.lostAt ? ` em ${formatDateTime(d.lostAt)}` : ''}.</b>
          {d.lostReason ? ` Motivo: ${d.lostReason}` : ' Sem motivo registrado.'}
        </Callout>
      )}
      {d.status === 'OPEN' && !d.client && can('proposal', 'create') && (
        <Callout tone="info" className="mb-6">
          Para criar a proposta, cadastre o lead como cliente e escolha-o na negociação em{' '}
          <b>Editar</b>.{' '}
          {can('client', 'create') && (
            <Link href="/clients/new" className="font-medium text-emerald-700 hover:underline">
              Cadastrar cliente
            </Link>
          )}
        </Callout>
      )}

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem] xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="flex min-w-0 flex-col gap-6">
          <AiSummaryCard resource={RESOURCES.deals} id={d.id} subject="da negociação" />
          <Card>
            <CardHeader title="Dados da negociação" />
            <DetailList
              columns={3}
              items={[
                {
                  label: d.client ? 'Cliente' : 'Lead',
                  value: d.client ? (
                    <Link
                      href={`/clients/${d.client.id}`}
                      className="text-emerald-700 hover:underline"
                    >
                      {d.client.name}
                    </Link>
                  ) : (
                    d.leadName
                  ),
                },
                ...(d.client
                  ? []
                  : [
                      { label: 'E-mail do lead', value: d.leadEmail },
                      { label: 'Telefone do lead', value: formatPhone(d.leadPhone), mono: true },
                    ]),
                { label: 'Ramo', value: d.line?.name },
                { label: 'Seguradora', value: d.insurer?.name },
                {
                  label: 'Prêmio previsto',
                  value: d.expectedPremium ? (
                    <span className="font-display text-2xl font-light tracking-tight">
                      {formatMoney(d.expectedPremium)}
                    </span>
                  ) : null,
                },
                {
                  label: 'Previsão de fechamento',
                  value: formatDateOnly(d.expectedCloseDate),
                  mono: true,
                },
                { label: 'Responsável', value: d.owner?.name },
                { label: 'Agente', value: d.agent?.name },
                { label: 'Produtor', value: d.producer?.name ?? 'Sem produtor' },
                { label: 'Criada em', value: formatDateTime(d.createdAt), mono: true },
              ]}
            />
          </Card>
          {d.notes && (
            <Card>
              <CardHeader title="Observações" />
              <p className="text-sm leading-relaxed whitespace-pre-line text-forest-800">
                {d.notes}
              </p>
            </Card>
          )}
          <DealActivities dealId={d.id} canCreate={can('deal', 'update')} />
        </div>

        <div className="flex flex-col gap-6 lg:sticky lg:top-24">
          {canMove && stages.length > 0 && <StageCard deal={d} stages={stages} />}
          <Card>
            <CardHeader title="Proposta" />
            {d.proposal ? (
              <Link
                href={`/proposals/${d.proposal.id}`}
                className="group flex items-center justify-between gap-3 rounded-tile border border-forest-900/5 p-4 transition-colors hover:border-emerald-500/20 hover:bg-forest-50"
              >
                <span className="flex flex-col gap-2">
                  <span className="font-mono text-sm text-forest-950">{d.proposal.number}</span>
                  <ProposalStatusBadge status={d.proposal.status} />
                </span>
                <Icon
                  name="lucide:arrow-right"
                  size={18}
                  className="text-forest-500 transition-transform group-hover:translate-x-1 group-hover:text-emerald-700"
                />
              </Link>
            ) : (
              <p className="text-sm leading-relaxed text-forest-600">
                {d.status === 'OPEN'
                  ? 'Sem proposta ainda. Ao gerar a apólice da proposta criada daqui, a negociação vai sozinha para ganho.'
                  : 'Negociação encerrada sem proposta.'}
              </p>
            )}
          </Card>
        </div>
      </div>

      {editing && <DealDrawer open onClose={() => setEditing(false)} deal={d} stages={stages} />}
      <ConfirmDialog
        open={deleting}
        onClose={() => setDeleting(false)}
        onConfirm={() => remove.mutate()}
        loading={remove.isPending}
        tone="danger"
        title="Excluir negociação"
        description={
          <>
            <b className="font-medium text-forest-950">{d.title}</b> e as atividades dela serão
            apagadas. Esta ação não pode ser desfeita.
          </>
        }
        confirmLabel="Excluir"
      />
    </div>
  );
}
