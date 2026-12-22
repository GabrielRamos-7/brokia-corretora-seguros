'use client';

// Peças das renovações (PRD, seção 8.11) usadas na fila e no detalhe: prazo até o vencimento,
// atribuição do responsável e início da proposta de renovação. Quem decide é a API: responsável
// precisa ser membro e enxergar a apólice; a proposta só nasce de renovação aberta.
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { ProposalResponse, RenewalResponse } from '@brokia/shared';
import { RENEWAL_OPEN_STATUSES } from '@brokia/shared';
import { AsyncSelect, type AsyncOption } from '@/components/forms/async-select';
import { insurerOption, loadAssignees, loadInsurers } from '@/components/domain/option-loaders';
import { Badge, type BadgeTone } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { toast } from '@/components/ui/toast';
import { useMeData } from '@/hooks/use-me';
import { usePermissions } from '@/hooks/use-permissions';
import { api } from '@/lib/api-client';
import { errorMessage } from '@/lib/api-error';
import { RESOURCES } from '@/lib/query-client';

/** Texto do prazo: "vence hoje", "vence em 12 dias", "venceu há 3 dias". */
export function dueLabel(days: number): string {
  if (days === 0) return 'vence hoje';
  if (days === 1) return 'vence amanhã';
  if (days > 1) return `vence em ${days} dias`;
  if (days === -1) return 'venceu ontem';
  return `venceu há ${Math.abs(days)} dias`;
}

/** Tom do prazo de uma renovação aberta: vencida danger, até 7 dias warning, até 30 forest. */
export function dueTone(days: number): BadgeTone {
  if (days < 0) return 'danger';
  if (days <= 7) return 'warning';
  return 'forest';
}

export function isOpenRenewal(renewal: Pick<RenewalResponse, 'status'>): boolean {
  return RENEWAL_OPEN_STATUSES.includes(renewal.status);
}

/** Selo do prazo (só para renovações abertas). */
export function DueChip({ renewal }: { renewal: RenewalResponse }) {
  if (!isOpenRenewal(renewal)) return null;
  const tone = dueTone(renewal.daysUntilDue);
  return (
    <Badge tone={tone} dot={tone !== 'forest'} pulse={tone === 'danger'}>
      {dueLabel(renewal.daysUntilDue)}
    </Badge>
  );
}

/** A proposta pode ser (re)iniciada: renovação pendente ou proposta anterior encerrada. */
export function canStartProposal(renewal: RenewalResponse): boolean {
  if (renewal.status === 'PENDING') return true;
  return (
    renewal.status === 'IN_PROGRESS' &&
    !!renewal.proposal &&
    ['REJECTED', 'CANCELLED', 'EXPIRED'].includes(renewal.proposal.status)
  );
}

export function AssignRenewalDialog({
  renewal,
  onClose,
}: {
  renewal: RenewalResponse;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const me = useMeData();
  const { can } = usePermissions();
  // Escolher qualquer membro exige ver os membros; sem isso, só "atribuir a mim".
  const canPickMember = can('member', 'read');
  const current = renewal.assignedTo;
  const [selected, setSelected] = useState<AsyncOption | null>(
    current ? { value: current.id, label: current.name } : null,
  );
  const [error, setError] = useState<string | null>(null);

  const assign = useMutation({
    mutationFn: (assignedToUserId: string | null) =>
      api<RenewalResponse>(`/renewals/${renewal.id}`, {
        method: 'PATCH',
        body: { assignedToUserId },
      }),
    onSuccess: async (saved) => {
      await queryClient.invalidateQueries({ queryKey: [RESOURCES.renewals] });
      toast.success(
        saved.assignedTo
          ? {
              title: `Renovação atribuída a ${saved.assignedTo.name}.`,
              description:
                saved.assignedTo.id === me.user.id ? undefined : 'A pessoa recebe um e-mail.',
            }
          : 'Responsável removido.',
      );
      onClose();
    },
    onError: (err) => setError(errorMessage(err)),
  });

  const target = selected?.value ?? null;
  const unchanged = target === (current?.id ?? null);

  return (
    <Dialog
      open
      onClose={() => {
        if (!assign.isPending) onClose();
      }}
      title="Responsável pela renovação"
      description={`Apólice ${renewal.previousPolicy.policyNumber} · ${renewal.previousPolicy.client.name}. Agentes e produtores só podem assumir renovações da própria carteira.`}
      size="sm"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={assign.isPending}>
            Cancelar
          </Button>
          {current && (
            <Button
              variant="ghost"
              icon="lucide:x"
              disabled={assign.isPending}
              onClick={() => assign.mutate(null)}
            >
              Remover
            </Button>
          )}
          <Button
            variant="dark"
            icon="lucide:user-check"
            loading={assign.isPending}
            disabled={!target || unchanged}
            onClick={() => assign.mutate(target)}
          >
            Atribuir
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {canPickMember ? (
          <Field label="Membro" error={error ?? undefined}>
            <AsyncSelect
              value={target}
              selected={selected}
              onChange={(option) => {
                setSelected(option);
                setError(null);
              }}
              loadOptions={loadAssignees}
              queryKey={['members', 'select', 'assignees']}
              placeholder="Selecione o responsável"
              searchPlaceholder="Buscar por nome ou e-mail"
              emptyText="Nenhum membro encontrado."
              clearable={false}
            />
          </Field>
        ) : (
          error && <p className="text-sm text-danger-700">{error}</p>
        )}
        {current?.id !== me.user.id && (
          <Button
            variant="secondary"
            size="sm"
            icon="lucide:user-check"
            className="self-start"
            onClick={() => setSelected({ value: me.user.id, label: me.user.name })}
          >
            Atribuir a mim
          </Button>
        )}
        {!canPickMember && selected && (
          <p className="text-sm text-forest-700">
            Responsável escolhido: <b className="text-forest-950">{selected.label}</b>
          </p>
        )}
      </div>
    </Dialog>
  );
}

export function StartProposalDialog({
  renewal,
  onClose,
}: {
  renewal: RenewalResponse;
  onClose: () => void;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const previous = renewal.previousPolicy.insurer;
  const [insurer, setInsurer] = useState<AsyncOption>(insurerOption(previous));
  const [error, setError] = useState<string | null>(null);

  const start = useMutation({
    mutationFn: () =>
      api<ProposalResponse>(`/renewals/${renewal.id}/proposal`, {
        method: 'POST',
        body: insurer.value === previous.id ? {} : { insurerId: insurer.value },
      }),
    onSuccess: async (proposal) => {
      await Promise.all(
        [RESOURCES.renewals, RESOURCES.proposals, RESOURCES.policies, RESOURCES.clients].map(
          (name) => queryClient.invalidateQueries({ queryKey: [name] }),
        ),
      );
      toast.success({
        title: `Proposta ${proposal.number} criada.`,
        description: 'Ajuste prêmio, itens e coberturas e siga para o envio à seguradora.',
      });
      router.push(`/proposals/${proposal.id}`);
    },
    onError: (err) => setError(errorMessage(err)),
  });

  return (
    <Dialog
      open
      onClose={() => {
        if (!start.isPending) onClose();
      }}
      title="Iniciar proposta de renovação?"
      description="A proposta nasce em rascunho com o cliente, o ramo, os parceiros e os itens ativos da apólice anterior. A vigência começa no fim da anterior, com a mesma duração; prêmios vêm como ponto de partida."
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={start.isPending}>
            Voltar
          </Button>
          <Button
            variant="primary"
            icon="lucide:file-plus"
            loading={start.isPending}
            onClick={() => start.mutate()}
          >
            Iniciar proposta
          </Button>
        </>
      }
    >
      <Field
        label="Seguradora"
        hint="Mantenha a atual ou cote a renovação em outra seguradora."
        error={error ?? undefined}
      >
        <AsyncSelect
          value={insurer.value}
          selected={insurer}
          onChange={(option) => {
            if (option) setInsurer(option);
            setError(null);
          }}
          loadOptions={loadInsurers}
          queryKey={['insurers', 'select']}
          placeholder="Selecione a seguradora"
          searchPlaceholder="Buscar seguradora"
          emptyText="Nenhuma seguradora ativa encontrada."
          clearable={false}
        />
      </Field>
    </Dialog>
  );
}
