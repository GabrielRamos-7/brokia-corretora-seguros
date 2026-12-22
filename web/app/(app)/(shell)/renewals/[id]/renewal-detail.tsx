'use client';

// Detalhe da renovação (jornada J6; PRD, seção 8.11): apólice anterior, prazo, responsável,
// proposta de renovação e, quando concluída, a nova apólice. Ações: iniciar a proposta (ou uma
// nova, se a anterior terminou sem apólice), atribuir, marcar como perdida e observações.
import { useMutation, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { renewalUpdateBodySchema, type RenewalResponse } from '@brokia/shared';
import { ReasonDialog } from '@/components/domain/post-sale/reason-dialog';
import {
  AssignRenewalDialog,
  DueChip,
  StartProposalDialog,
  canStartProposal,
  dueLabel,
  isOpenRenewal,
} from '@/components/domain/post-sale/renewal-dialogs';
import {
  PolicyStatusBadge,
  ProposalStatusBadge,
  RenewalStatusBadge,
} from '@/components/domain/status-badge';
import { StatusTimeline, type TimelineStep } from '@/components/domain/status-timeline';
import { BackLink, DetailError, DetailSkeleton } from '@/components/layout/detail-states';
import { PageHeader } from '@/components/layout/page-header';
import { Button, ButtonLink } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { DetailList } from '@/components/ui/detail-list';
import { Dialog } from '@/components/ui/dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { Field } from '@/components/ui/field';
import { Icon } from '@/components/ui/icon';
import { Textarea } from '@/components/ui/textarea';
import { toast } from '@/components/ui/toast';
import { usePermissions } from '@/hooks/use-permissions';
import { useResourceDetail } from '@/hooks/use-resource';
import { api } from '@/lib/api-client';
import { errorMessage } from '@/lib/api-error';
import { translateKnownMessage } from '@/lib/api-messages';
import { formatDateOnly, formatDateTime, formatMoney, formatTerm } from '@/lib/format';
import { RESOURCES } from '@/lib/query-client';

type DialogKind = 'start' | 'assign' | 'lost' | 'notes' | null;

function renewalTimeline(r: RenewalResponse): TimelineStep[] {
  const steps: TimelineStep[] = [
    {
      key: 'created',
      label: r.createdById ? 'Criada manualmente' : 'Criada pela varredura de vencimentos',
      state: r.status === 'PENDING' ? 'current' : 'done',
      date: formatDateTime(r.createdAt),
    },
  ];
  if (r.proposal) {
    const closed = ['REJECTED', 'CANCELLED', 'EXPIRED'].includes(r.proposal.status);
    steps.push({
      key: 'proposal',
      label: closed ? 'Proposta encerrada sem apólice' : 'Proposta de renovação iniciada',
      state: r.status === 'IN_PROGRESS' ? 'current' : closed ? 'failed' : 'done',
      description: (
        <Link
          href={`/proposals/${r.proposal.id}`}
          className="font-mono text-emerald-700 hover:underline"
        >
          {r.proposal.number}
        </Link>
      ),
    });
  }
  switch (r.status) {
    case 'PENDING':
    case 'IN_PROGRESS':
      if (!r.proposal) {
        steps.push({ key: 'proposal', label: 'Proposta de renovação', state: 'upcoming' });
      }
      steps.push({ key: 'renewed', label: 'Nova apólice emitida', state: 'upcoming' });
      break;
    case 'RENEWED':
      steps.push({
        key: 'renewed',
        label: 'Renovada',
        state: 'done',
        date: formatDateTime(r.updatedAt),
        description: r.newPolicy && (
          <Link
            href={`/policies/${r.newPolicy.id}`}
            className="font-mono text-emerald-700 hover:underline"
          >
            {r.newPolicy.policyNumber}
          </Link>
        ),
      });
      break;
    case 'LOST':
      steps.push({
        key: 'lost',
        label: 'Perdida',
        state: 'failed',
        date: formatDateTime(r.updatedAt),
        description: r.lostReason,
      });
      break;
    case 'CANCELLED':
      steps.push({
        key: 'cancelled',
        label: 'Cancelada com a apólice anterior',
        state: 'failed',
        date: formatDateTime(r.updatedAt),
      });
      break;
  }
  return steps;
}

function NotesDialog({ renewal, onClose }: { renewal: RenewalResponse; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [notes, setNotes] = useState(renewal.notes ?? '');
  const [error, setError] = useState<string | null>(null);
  const save = useMutation({
    mutationFn: (body: { notes: string | null }) =>
      api<RenewalResponse>(`/renewals/${renewal.id}`, { method: 'PATCH', body }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: [RESOURCES.renewals] });
      toast.success('Observações salvas.');
      onClose();
    },
    onError: (err) => setError(errorMessage(err)),
  });

  const submit = () => {
    const parsed = renewalUpdateBodySchema.safeParse({ notes: notes.trim() ? notes : null });
    if (!parsed.success) {
      setError(translateKnownMessage(parsed.error.issues[0]?.message ?? 'Valor inválido.'));
      return;
    }
    save.mutate({ notes: parsed.data.notes ?? null });
  };

  return (
    <Dialog
      open
      onClose={() => {
        if (!save.isPending) onClose();
      }}
      title="Observações da renovação"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={save.isPending}>
            Cancelar
          </Button>
          <Button
            variant="dark"
            icon="lucide:check"
            loading={save.isPending}
            disabled={notes === (renewal.notes ?? '')}
            onClick={submit}
          >
            Salvar
          </Button>
        </>
      }
    >
      <Field label="Observações internas" optional error={error ?? undefined}>
        <Textarea
          rows={6}
          value={notes}
          onChange={(event) => {
            setNotes(event.target.value);
            setError(null);
          }}
        />
      </Field>
    </Dialog>
  );
}

export function RenewalDetail() {
  const { id } = useParams<{ id: string }>();
  const queryClient = useQueryClient();
  const { can } = usePermissions();
  const [dialog, setDialog] = useState<DialogKind>(null);
  const [lostError, setLostError] = useState<string | null>(null);
  const renewal = useResourceDetail<RenewalResponse>(RESOURCES.renewals, id);

  const markLost = useMutation({
    mutationFn: (reason: string) =>
      api<RenewalResponse>(`/renewals/${id}/lost`, { method: 'POST', body: { reason } }),
    onSuccess: async (saved) => {
      await Promise.all(
        [RESOURCES.renewals, RESOURCES.proposals, RESOURCES.policies].map((name) =>
          queryClient.invalidateQueries({ queryKey: [name] }),
        ),
      );
      toast.success({
        title: 'Renovação marcada como perdida.',
        description: saved.proposal ? 'A proposta em aberto foi cancelada junto.' : undefined,
      });
      setDialog(null);
    },
    onError: (err) => setLostError(errorMessage(err)),
  });

  if (renewal.isPending) return <DetailSkeleton />;
  if (renewal.isError) {
    return (
      <DetailError
        error={renewal.error}
        backHref="/renewals"
        backLabel="Voltar às renovações"
        onRetry={() => renewal.refetch()}
      />
    );
  }
  const r = renewal.data;
  const p = r.previousPolicy;
  const open = isOpenRenewal(r);
  const canStart = canStartProposal(r) && can('renewal', 'start-proposal');
  const canAssign = open && can('renewal', 'assign');
  const canLose = open && can('renewal', 'mark-lost');
  const canNotes = can('renewal', 'assign');

  return (
    <div className="animate-rise">
      <BackLink href="/renewals">Renovações</BackLink>
      <PageHeader
        eyebrow="Renovação"
        title={<span className="font-mono tracking-tight">{p.policyNumber}</span>}
        description={
          <span className="flex flex-wrap items-center gap-3">
            <Link
              href={`/clients/${p.client.id}`}
              className="text-base text-forest-800 hover:text-emerald-700"
            >
              {p.client.name}
            </Link>
            <RenewalStatusBadge status={r.status} />
            <DueChip renewal={r} />
          </span>
        }
        actions={
          <>
            {canLose && (
              <Button
                variant="ghost"
                icon="lucide:ban"
                onClick={() => setDialog('lost')}
                className="text-danger-700 hover:bg-danger-50 hover:text-danger-700"
              >
                Marcar perdida
              </Button>
            )}
            {canAssign && (
              <Button variant="ghost" icon="lucide:user-check" onClick={() => setDialog('assign')}>
                {r.assignedTo ? 'Trocar responsável' : 'Atribuir'}
              </Button>
            )}
            {r.proposal && !canStart && (
              <ButtonLink
                href={`/proposals/${r.proposal.id}`}
                variant="dark"
                icon="lucide:file-pen-line"
                iconRight="lucide:arrow-right"
              >
                Ver proposta
              </ButtonLink>
            )}
            {canStart && (
              <Button variant="primary" icon="lucide:file-plus" onClick={() => setDialog('start')}>
                {r.proposal ? 'Iniciar nova proposta' : 'Iniciar proposta de renovação'}
              </Button>
            )}
          </>
        }
      />

      {r.status === 'RENEWED' && r.newPolicy && (
        <div className="mb-6 flex items-start gap-3 rounded-2xl border border-emerald-500/20 bg-emerald-50 p-4 text-sm text-emerald-900">
          <Icon name="lucide:circle-check" size={18} className="mt-0.5 shrink-0 text-emerald-600" />
          <div className="leading-relaxed">
            Renovada: a apólice{' '}
            <Link href={`/policies/${p.id}`} className="font-mono font-medium underline">
              {p.policyNumber}
            </Link>{' '}
            foi substituída pela{' '}
            <Link href={`/policies/${r.newPolicy.id}`} className="font-mono font-medium underline">
              {r.newPolicy.policyNumber}
            </Link>
            .
          </div>
        </div>
      )}
      {r.status === 'IN_PROGRESS' && canStart && r.proposal && (
        <div className="mb-6 flex items-start gap-3 rounded-2xl border border-warning-200 bg-warning-50 p-4 text-sm text-warning-800">
          <Icon
            name="lucide:triangle-alert"
            size={18}
            className="mt-0.5 shrink-0 text-warning-600"
          />
          <div className="leading-relaxed">
            A proposta <span className="font-mono">{r.proposal.number}</span> terminou sem apólice.
            Inicie uma nova proposta ou marque a renovação como perdida.
          </div>
        </div>
      )}
      {r.status === 'LOST' && r.lostReason && (
        <div className="mb-6 flex items-start gap-3 rounded-2xl border border-danger-200 bg-danger-50 p-4 text-sm text-danger-700">
          <Icon name="lucide:circle-alert" size={18} className="mt-0.5 shrink-0 text-danger-600" />
          <div className="leading-relaxed">
            <b>Perdida:</b> {r.lostReason}
          </div>
        </div>
      )}

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="flex min-w-0 flex-col gap-6">
          <Card>
            <CardHeader
              title="Apólice a renovar"
              actions={
                <ButtonLink
                  href={`/policies/${p.id}`}
                  variant="ghost"
                  size="sm"
                  iconRight="lucide:arrow-right"
                >
                  Abrir apólice
                </ButtonLink>
              }
            />
            <DetailList
              columns={3}
              items={[
                {
                  label: 'Apólice',
                  value: (
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="font-mono">{p.policyNumber}</span>
                      <PolicyStatusBadge status={p.status} />
                    </span>
                  ),
                },
                { label: 'Seguradora', value: p.insurer.name },
                { label: 'Ramo', value: `${p.line.name} (${p.line.code})` },
                { label: 'Vigência', value: formatTerm(p.startDate, p.endDate), mono: true },
                { label: 'Prêmio líquido', value: formatMoney(p.netPremium), mono: true },
                { label: 'Prêmio total', value: formatMoney(p.totalPremium), mono: true },
                { label: 'Produtor', value: p.producer?.name ?? 'Direto da corretora' },
                { label: 'Agente', value: p.agent?.name },
              ]}
            />
          </Card>

          <Card>
            <CardHeader
              title="Proposta de renovação"
              description="Nasce da apólice anterior; ao virar apólice, a renovação é concluída."
            />
            {r.proposal ? (
              <div className="flex flex-wrap items-center justify-between gap-4 rounded-tile border border-forest-900/5 bg-forest-50/50 p-4 md:p-5">
                <div className="flex items-center gap-3">
                  <span className="flex size-10 items-center justify-center rounded-xl border border-forest-900/5 bg-white text-forest-600">
                    <Icon name="lucide:file-pen-line" size={20} />
                  </span>
                  <div>
                    <Link
                      href={`/proposals/${r.proposal.id}`}
                      className="font-mono text-sm font-medium text-forest-950 hover:text-emerald-700"
                    >
                      {r.proposal.number}
                    </Link>
                    <div className="mt-1">
                      <ProposalStatusBadge status={r.proposal.status} />
                    </div>
                  </div>
                </div>
                {r.newPolicy && (
                  <ButtonLink
                    href={`/policies/${r.newPolicy.id}`}
                    variant="secondary"
                    size="sm"
                    icon="lucide:shield-check"
                  >
                    Nova apólice {r.newPolicy.policyNumber}
                  </ButtonLink>
                )}
              </div>
            ) : (
              <EmptyState
                icon="lucide:file-plus"
                title="Nenhuma proposta ainda"
                description="A proposta copia cliente, ramo, parceiros, itens ativos e coberturas da apólice anterior."
                action={
                  canStart && (
                    <Button
                      variant="secondary"
                      icon="lucide:file-plus"
                      onClick={() => setDialog('start')}
                    >
                      Iniciar proposta de renovação
                    </Button>
                  )
                }
                className="py-8"
              />
            )}
          </Card>

          <Card>
            <CardHeader
              title="Observações"
              actions={
                canNotes && (
                  <Button
                    variant="ghost"
                    size="sm"
                    icon="lucide:pencil"
                    onClick={() => setDialog('notes')}
                  >
                    Editar
                  </Button>
                )
              }
            />
            {r.notes ? (
              <p className="text-sm leading-relaxed whitespace-pre-line text-forest-800">
                {r.notes}
              </p>
            ) : (
              <p className="text-sm text-forest-600">Sem observações.</p>
            )}
          </Card>
        </div>

        <div className="flex flex-col gap-6 lg:sticky lg:top-24">
          <aside className="relative overflow-hidden rounded-panel bg-forest-950 p-8 text-white">
            <div
              aria-hidden
              className="bg-grid-dark pointer-events-none absolute inset-0 opacity-60"
            />
            <div
              aria-hidden
              className="pointer-events-none absolute -top-24 -right-16 size-72 rounded-full bg-emerald-500/15 blur-[90px]"
            />
            <div className="relative flex flex-col gap-6">
              <div>
                <p className="text-[10px] font-semibold tracking-widest text-forest-300 uppercase">
                  Vencimento
                </p>
                <p className="mt-1 font-display text-4xl font-light tracking-tight">
                  {formatDateOnly(r.dueDate)}
                </p>
                {open && (
                  <p className="mt-1 text-sm text-forest-200">
                    {dueLabel(r.daysUntilDue).replace(/^./, (c) => c.toUpperCase())}
                  </p>
                )}
              </div>
              <dl className="grid gap-3 border-t border-white/10 pt-6 text-sm">
                <div>
                  <dt className="text-[10px] font-semibold tracking-widest text-forest-300 uppercase">
                    Responsável
                  </dt>
                  <dd className="mt-1">
                    {r.assignedTo?.name ?? (
                      <span className="text-white/70">Sem responsável (avisos vão à gestão)</span>
                    )}
                  </dd>
                </div>
              </dl>
            </div>
          </aside>
          <Card>
            <CardHeader title="Andamento" />
            <StatusTimeline label="Andamento da renovação" steps={renewalTimeline(r)} />
          </Card>
        </div>
      </div>

      {dialog === 'start' && <StartProposalDialog renewal={r} onClose={() => setDialog(null)} />}
      {dialog === 'assign' && <AssignRenewalDialog renewal={r} onClose={() => setDialog(null)} />}
      {dialog === 'notes' && <NotesDialog renewal={r} onClose={() => setDialog(null)} />}
      {dialog === 'lost' && (
        <ReasonDialog
          open
          onClose={() => {
            setDialog(null);
            setLostError(null);
          }}
          title="Marcar renovação como perdida?"
          description="Use quando o cliente não vai renovar pela corretora. Uma proposta de renovação em aberto é cancelada junto."
          confirmLabel="Marcar perdida"
          loading={markLost.isPending}
          error={lostError}
          onConfirm={(reason) => markLost.mutate(reason)}
        />
      )}
    </div>
  );
}
