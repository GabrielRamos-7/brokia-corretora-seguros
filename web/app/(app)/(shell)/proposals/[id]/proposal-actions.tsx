'use client';

// Ações do detalhe da proposta (PRD, seções 8.7.2 e 9.8). Os botões seguem as transições
// possíveis do status atual (PROPOSAL_TRANSITIONS, de @brokia/shared) e as permissões do papel;
// a decisão final é da API, cujos erros aparecem em toast ou no campo do modal.
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import {
  PROPOSAL_TRANSITIONS,
  proposalStatusBodySchema,
  type ProposalResponse,
  type ProposalStatusBody,
} from '@brokia/shared';
import { GeneratePolicyDialog } from '@/components/domain/generate-policy-dialog';
import { Button, ButtonLink } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Dialog } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { toast } from '@/components/ui/toast';
import { useMeData } from '@/hooks/use-me';
import { usePermissions } from '@/hooks/use-permissions';
import { api } from '@/lib/api-client';
import { errorMessage } from '@/lib/api-error';
import { translateKnownMessage } from '@/lib/api-messages';
import { RESOURCES } from '@/lib/query-client';

type DialogKind = 'approve' | 'reject' | 'cancel' | 'delete' | 'policy' | null;

const SUCCESS: Record<ProposalStatusBody['status'], string> = {
  SENT: 'Proposta enviada à seguradora.',
  UNDER_ANALYSIS: 'Proposta marcada como em análise.',
  APPROVED: 'Proposta aprovada.',
  REJECTED: 'Proposta recusada.',
  CANCELLED: 'Proposta cancelada.',
};

/** Modal com um campo de texto (motivo ou número da seguradora). */
function TextDialog({
  open,
  onClose,
  title,
  description,
  label,
  hint,
  initial = '',
  multiline,
  optional,
  confirmLabel,
  tone = 'default',
  loading,
  error,
  onConfirm,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description: string;
  label: string;
  hint?: string;
  initial?: string;
  multiline?: boolean;
  optional?: boolean;
  confirmLabel: string;
  tone?: 'default' | 'danger';
  loading: boolean;
  error: string | null;
  onConfirm: (value: string) => void;
}) {
  const [value, setValue] = useState(initial);
  return (
    <Dialog
      open={open}
      onClose={() => {
        if (!loading) onClose();
      }}
      title={title}
      description={description}
      size="sm"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={loading}>
            Voltar
          </Button>
          <Button
            variant={tone === 'danger' ? 'danger' : 'dark'}
            loading={loading}
            onClick={() => onConfirm(value)}
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      <Field label={label} hint={hint} optional={optional} error={error ?? undefined}>
        {multiline ? (
          <Textarea rows={4} value={value} onChange={(e) => setValue(e.target.value)} />
        ) : (
          <Input
            className="font-mono"
            autoComplete="off"
            value={value}
            onChange={(e) => setValue(e.target.value)}
          />
        )}
      </Field>
    </Dialog>
  );
}

export function ProposalActions({ proposal }: { proposal: ProposalResponse }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const me = useMeData();
  const { can, role } = usePermissions();
  const [dialog, setDialog] = useState<DialogKind>(null);
  const [fieldError, setFieldError] = useState<string | null>(null);

  const allowed = PROPOSAL_TRANSITIONS[proposal.status];
  const isPortfolio = role === 'agent' || role === 'producer';

  const invalidate = () =>
    Promise.all(
      [RESOURCES.proposals, RESOURCES.clients].map((name) =>
        queryClient.invalidateQueries({ queryKey: [name] }),
      ),
    );

  const close = () => {
    setDialog(null);
    setFieldError(null);
  };

  const changeStatus = useMutation({
    mutationFn: (body: ProposalStatusBody) =>
      api<ProposalResponse>(`/proposals/${proposal.id}/status`, { method: 'POST', body }),
    onSuccess: async (_data, body) => {
      await invalidate();
      close();
      toast.success(SUCCESS[body.status]);
    },
    onError: (error) => {
      if (dialog === 'reject' || dialog === 'cancel' || dialog === 'approve') {
        setFieldError(errorMessage(error));
      } else {
        toast.error(errorMessage(error));
      }
    },
  });

  /** Confere o formato do corpo (motivo de 3 a 500 caracteres...) antes de chamar a API. */
  const submitStatus = (body: Record<string, unknown>) => {
    const parsed = proposalStatusBodySchema.safeParse(body);
    if (!parsed.success) {
      setFieldError(translateKnownMessage(parsed.error.issues[0]?.message ?? 'Valor inválido.'));
      return;
    }
    setFieldError(null);
    changeStatus.mutate(parsed.data);
  };

  const duplicate = useMutation({
    mutationFn: () =>
      api<ProposalResponse>(`/proposals/${proposal.id}/duplicate`, { method: 'POST' }),
    onSuccess: async (copy) => {
      await invalidate();
      toast.success({ title: 'Proposta duplicada.', description: `Novo rascunho ${copy.number}.` });
      router.push(`/proposals/${copy.id}`);
    },
    onError: (error) => toast.error(errorMessage(error)),
  });

  const remove = useMutation({
    mutationFn: () => api<void>(`/proposals/${proposal.id}`, { method: 'DELETE' }),
    onSuccess: () => {
      close();
      toast.success('Rascunho excluído.');
      router.push('/proposals');
      queryClient.removeQueries({ queryKey: [RESOURCES.proposals, 'detail', proposal.id] });
      void invalidate();
    },
    onError: (error) => {
      close();
      toast.error(errorMessage(error));
    },
  });

  const isDraft = proposal.status === 'DRAFT';
  const canEdit = isDraft && can('proposal', 'update');
  const canSend = allowed.includes('SENT') && can('proposal', 'submit');
  const canAnalysis = allowed.includes('UNDER_ANALYSIS') && can('proposal', 'approve');
  const canApprove = allowed.includes('APPROVED') && can('proposal', 'approve');
  const canReject = allowed.includes('REJECTED') && can('proposal', 'reject');
  const canCancel = allowed.includes('CANCELLED') && can('proposal', 'cancel');
  const canDelete =
    isDraft && can('proposal', 'delete') && (!isPortfolio || proposal.createdById === me.user.id);
  const canDuplicate = can('proposal', 'create');
  const canGenerate = proposal.status === 'APPROVED' && can('policy', 'create');
  const pendingStatus = changeStatus.isPending ? changeStatus.variables?.status : null;

  return (
    <>
      {canDelete && (
        <Button
          variant="ghost"
          icon="lucide:trash-2"
          onClick={() => setDialog('delete')}
          className="text-danger-700 hover:bg-danger-50 hover:text-danger-700"
        >
          Excluir
        </Button>
      )}
      {canCancel && (
        <Button variant="ghost" icon="lucide:ban" onClick={() => setDialog('cancel')}>
          Cancelar
        </Button>
      )}
      {canDuplicate && (
        <Button
          variant="ghost"
          icon="lucide:copy"
          loading={duplicate.isPending}
          onClick={() => duplicate.mutate()}
        >
          Duplicar
        </Button>
      )}
      {canEdit && (
        <ButtonLink href={`/proposals/${proposal.id}/edit`} variant="ghost" icon="lucide:pencil">
          Editar
        </ButtonLink>
      )}
      {canReject && (
        <Button variant="ghost" icon="lucide:thumbs-down" onClick={() => setDialog('reject')}>
          Recusar
        </Button>
      )}
      {canAnalysis && (
        <Button
          variant="secondary"
          icon="lucide:scan-search"
          loading={pendingStatus === 'UNDER_ANALYSIS'}
          onClick={() => submitStatus({ status: 'UNDER_ANALYSIS' })}
        >
          Em análise
        </Button>
      )}
      {canApprove && (
        <Button variant="dark" icon="lucide:thumbs-up" onClick={() => setDialog('approve')}>
          Aprovar
        </Button>
      )}
      {canSend && (
        <Button
          variant="dark"
          icon="lucide:send"
          loading={pendingStatus === 'SENT'}
          onClick={() => submitStatus({ status: 'SENT' })}
        >
          Enviar à seguradora
        </Button>
      )}
      {canGenerate && (
        <Button variant="primary" icon="lucide:shield-check" onClick={() => setDialog('policy')}>
          Gerar apólice
        </Button>
      )}
      {proposal.status === 'CONVERTED' && proposal.policyId && (
        <ButtonLink
          href={`/policies/${proposal.policyId}`}
          variant="dark"
          icon="lucide:shield-check"
          iconRight="lucide:arrow-right"
        >
          Ver apólice
        </ButtonLink>
      )}

      {dialog === 'approve' && (
        <TextDialog
          open
          onClose={close}
          title="Aprovar proposta?"
          description="Registra a aceitação da seguradora. Depois de aprovada, a proposta pode gerar a apólice."
          label="Nº da proposta na seguradora"
          optional
          initial={proposal.insurerProposalNumber ?? ''}
          confirmLabel="Aprovar"
          loading={changeStatus.isPending}
          error={fieldError}
          onConfirm={(value) =>
            submitStatus({
              status: 'APPROVED',
              ...(value.trim() ? { insurerProposalNumber: value } : {}),
            })
          }
        />
      )}
      {dialog === 'reject' && (
        <TextDialog
          open
          onClose={close}
          title="Recusar proposta?"
          description="Registra a recusa da seguradora. A proposta não volta a ser editável; para tentar de novo, duplique-a."
          label="Motivo da recusa"
          multiline
          confirmLabel="Recusar"
          tone="danger"
          loading={changeStatus.isPending}
          error={fieldError}
          onConfirm={(reason) => submitStatus({ status: 'REJECTED', reason })}
        />
      )}
      {dialog === 'cancel' && (
        <TextDialog
          open
          onClose={close}
          title="Cancelar proposta?"
          description="A proposta é encerrada e não pode mais gerar apólice."
          label="Motivo do cancelamento"
          multiline
          confirmLabel="Cancelar proposta"
          tone="danger"
          loading={changeStatus.isPending}
          error={fieldError}
          onConfirm={(reason) => submitStatus({ status: 'CANCELLED', reason })}
        />
      )}
      <ConfirmDialog
        open={dialog === 'delete'}
        onClose={close}
        onConfirm={() => remove.mutate()}
        loading={remove.isPending}
        tone="danger"
        title="Excluir rascunho?"
        description={`A proposta ${proposal.number} some das listas. Só rascunhos podem ser excluídos.`}
        confirmLabel="Excluir"
      />
      <GeneratePolicyDialog open={dialog === 'policy'} onClose={close} proposal={proposal} />
    </>
  );
}
