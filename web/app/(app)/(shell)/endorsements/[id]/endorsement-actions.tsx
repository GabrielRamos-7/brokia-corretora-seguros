'use client';

// Ações do endosso (PRD, seções 8.9 e 9.10): editar e solicitar (rascunho), emitir (rascunho ou
// solicitado, com número e data da seguradora), recusar e cancelar (com motivo). Os botões seguem
// ENDORSEMENT_TRANSITIONS e as permissões do papel; a API decide e revalida tudo.
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import {
  ENDORSEMENT_TRANSITIONS,
  endorsementIssueBodySchema,
  type EndorsementIssueBody,
  type EndorsementResponse,
  type EndorsementStatusBody,
} from '@brokia/shared';
import { DateInput } from '@/components/forms/date-input';
import { ReasonDialog } from '@/components/domain/post-sale/reason-dialog';
import { Button, ButtonLink } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { toast } from '@/components/ui/toast';
import { usePermissions } from '@/hooks/use-permissions';
import { api } from '@/lib/api-client';
import { ApiError, errorMessage } from '@/lib/api-error';
import { translateKnownMessage } from '@/lib/api-messages';
import { formatSignedMoney, todayDateOnly } from '@/lib/format';
import { RESOURCES } from '@/lib/query-client';

type DialogKind = 'issue' | 'reject' | 'cancel' | null;

const SUCCESS: Record<EndorsementStatusBody['status'], string> = {
  REQUESTED: 'Endosso solicitado à seguradora.',
  REJECTED: 'Endosso marcado como recusado.',
  CANCELLED: 'Endosso cancelado.',
};

function IssueDialog({
  endorsement,
  onClose,
}: {
  endorsement: EndorsementResponse;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [values, setValues] = useState<EndorsementIssueBody>({
    insurerEndorsementNumber: endorsement.insurerEndorsementNumber ?? '',
    issueDate: todayDateOnly(),
  });
  const [errors, setErrors] = useState<Partial<Record<keyof EndorsementIssueBody, string>>>({});

  const issue = useMutation({
    mutationFn: (body: EndorsementIssueBody) =>
      api<EndorsementResponse>(`/endorsements/${endorsement.id}/issue`, { method: 'POST', body }),
    onSuccess: async (saved) => {
      await Promise.all(
        [
          RESOURCES.endorsements,
          RESOURCES.policies,
          RESOURCES.clients,
          RESOURCES.commissions,
          RESOURCES.commissionSplits,
        ].map((name) => queryClient.invalidateQueries({ queryKey: [name] })),
      );
      const delta = Number(saved.premiumDelta);
      toast.success({
        title: `Endosso nº ${saved.number} emitido.`,
        description:
          delta > 0
            ? `Cobrança de ${formatSignedMoney(saved.totalDelta)} lançada em ${saved.installmentsCount} parcela(s).`
            : delta < 0
              ? 'Restituição registrada; o prêmio vigente da apólice foi atualizado.'
              : 'As alterações foram aplicadas à apólice.',
      });
      onClose();
    },
    onError: (error) => {
      if (error instanceof ApiError && error.status === 409 && /número/i.test(error.message)) {
        setErrors({ insurerEndorsementNumber: error.message });
      } else if (error instanceof ApiError && /data de emissão/i.test(error.message)) {
        setErrors({ issueDate: error.message });
      } else if (error instanceof ApiError && error.fieldIssues.length > 0) {
        setErrors(
          Object.fromEntries(error.fieldIssues.map((issue) => [issue.path, issue.message])),
        );
      } else {
        toast.error(errorMessage(error));
      }
    },
  });

  const submit = () => {
    const parsed = endorsementIssueBodySchema.safeParse(values);
    if (!parsed.success) {
      setErrors(
        Object.fromEntries(
          parsed.error.issues.map((issue) => [
            String(issue.path[0]),
            translateKnownMessage(issue.message),
          ]),
        ),
      );
      return;
    }
    setErrors({});
    issue.mutate(parsed.data);
  };

  return (
    <Dialog
      open
      onClose={() => {
        if (!issue.isPending) onClose();
      }}
      title="Emitir endosso?"
      description="Use os dados do documento emitido pela seguradora. A emissão aplica as alterações na apólice e não pode ser desfeita."
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={issue.isPending}>
            Voltar
          </Button>
          <Button
            variant="primary"
            icon="lucide:file-check"
            loading={issue.isPending}
            onClick={submit}
          >
            Emitir endosso
          </Button>
        </>
      }
    >
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
        className="grid gap-5 sm:grid-cols-2"
      >
        <Field label="Nº do endosso na seguradora" error={errors.insurerEndorsementNumber}>
          <Input
            className="font-mono"
            autoComplete="off"
            value={values.insurerEndorsementNumber}
            onChange={(event) => {
              setValues((v) => ({ ...v, insurerEndorsementNumber: event.target.value }));
              setErrors((e) => ({ ...e, insurerEndorsementNumber: undefined }));
            }}
          />
        </Field>
        <Field label="Data de emissão" error={errors.issueDate}>
          <DateInput
            max={todayDateOnly()}
            value={values.issueDate}
            onChange={(event) => {
              setValues((v) => ({ ...v, issueDate: event.target.value }));
              setErrors((e) => ({ ...e, issueDate: undefined }));
            }}
          />
        </Field>
        <button type="submit" hidden aria-hidden tabIndex={-1} />
      </form>
    </Dialog>
  );
}

export function EndorsementActions({ endorsement }: { endorsement: EndorsementResponse }) {
  const queryClient = useQueryClient();
  const { can } = usePermissions();
  const [dialog, setDialog] = useState<DialogKind>(null);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const allowed = ENDORSEMENT_TRANSITIONS[endorsement.status];

  const close = () => {
    setDialog(null);
    setFieldError(null);
  };

  const changeStatus = useMutation({
    mutationFn: (body: EndorsementStatusBody) =>
      api<EndorsementResponse>(`/endorsements/${endorsement.id}/status`, {
        method: 'POST',
        body,
      }),
    onSuccess: async (_data, body) => {
      await queryClient.invalidateQueries({ queryKey: [RESOURCES.endorsements] });
      close();
      toast.success(SUCCESS[body.status]);
    },
    onError: (error) => {
      if (dialog === 'reject' || dialog === 'cancel') setFieldError(errorMessage(error));
      else toast.error(errorMessage(error));
    },
  });

  const canUpdate = can('endorsement', 'update');
  const canEdit = endorsement.status === 'DRAFT' && canUpdate;
  const canRequest = allowed.includes('REQUESTED') && canUpdate;
  const canIssue = allowed.includes('ISSUED') && can('endorsement', 'issue');
  const canReject = allowed.includes('REJECTED') && canUpdate;
  const canCancel = allowed.includes('CANCELLED') && canUpdate;

  return (
    <>
      {canCancel && (
        <Button
          variant="ghost"
          icon="lucide:ban"
          onClick={() => setDialog('cancel')}
          className="text-danger-700 hover:bg-danger-50 hover:text-danger-700"
        >
          Cancelar
        </Button>
      )}
      {canReject && (
        <Button variant="ghost" icon="lucide:thumbs-down" onClick={() => setDialog('reject')}>
          Recusado
        </Button>
      )}
      {canEdit && (
        <ButtonLink
          href={`/endorsements/${endorsement.id}/edit`}
          variant="ghost"
          icon="lucide:pencil"
        >
          Editar
        </ButtonLink>
      )}
      {canRequest && (
        <Button
          variant="dark"
          icon="lucide:send"
          loading={changeStatus.isPending && changeStatus.variables?.status === 'REQUESTED'}
          onClick={() => changeStatus.mutate({ status: 'REQUESTED' })}
        >
          Solicitar à seguradora
        </Button>
      )}
      {canIssue && (
        <Button variant="primary" icon="lucide:file-check" onClick={() => setDialog('issue')}>
          Emitir
        </Button>
      )}

      {dialog === 'issue' && <IssueDialog endorsement={endorsement} onClose={close} />}
      {dialog === 'reject' && (
        <ReasonDialog
          open
          onClose={close}
          title="Marcar como recusado?"
          description="Registra a recusa da seguradora. O endosso é encerrado sem alterar a apólice."
          label="Motivo da recusa"
          confirmLabel="Marcar recusado"
          loading={changeStatus.isPending}
          error={fieldError}
          onConfirm={(reason) => changeStatus.mutate({ status: 'REJECTED', reason })}
        />
      )}
      {dialog === 'cancel' && (
        <ReasonDialog
          open
          onClose={close}
          title="Cancelar endosso?"
          description="O endosso é encerrado sem alterar a apólice. Endossos nunca são excluídos."
          label="Motivo do cancelamento"
          confirmLabel="Cancelar endosso"
          loading={changeStatus.isPending}
          error={fieldError}
          onConfirm={(reason) => changeStatus.mutate({ status: 'CANCELLED', reason })}
        />
      )}
    </>
  );
}
