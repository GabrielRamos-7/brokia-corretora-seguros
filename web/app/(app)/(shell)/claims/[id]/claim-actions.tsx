'use client';

// Ações do sinistro (PRD, seções 8.10 e 9.11). As transições seguem CLAIM_TRANSITIONS e pedem os
// valores de cada destino: aprovado (valor aprovado e franquia), negado (motivo), indenizado
// (valor e data do pagamento) e desistência (nota obrigatória); as demais aceitam uma nota. A API
// confere tudo (pago ≤ aprovado, data do pagamento...) e o erro volta no campo. Editar cobre a
// descrição, o local, o valor reclamado e o número da seguradora enquanto o sinistro não termina.
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useId, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import {
  CLAIM_FINAL_STATUSES,
  CLAIM_STATUS_LABELS,
  CLAIM_TRANSITIONS,
  claimStatusBodySchema,
  claimUpdateBodySchema,
  type ClaimResponse,
  type ClaimStatus,
  type ClaimStatusBody,
  type ClaimUpdateBody,
} from '@brokia/shared';
import { DateInput } from '@/components/forms/date-input';
import { MoneyInput } from '@/components/forms/money-input';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import type { IconName } from '@/components/ui/icons';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { toast } from '@/components/ui/toast';
import { usePermissions } from '@/hooks/use-permissions';
import { useResourceMutation } from '@/hooks/use-resource';
import { api } from '@/lib/api-client';
import { ApiError, errorMessage } from '@/lib/api-error';
import { translateKnownMessage } from '@/lib/api-messages';
import { handleFormError, type FieldErrorRule } from '@/lib/form-errors';
import { blankToUndefined, formResolver } from '@/lib/form-resolver';
import { formatDateOnly, formatMoney, todayDateOnly } from '@/lib/format';
import { RESOURCES } from '@/lib/query-client';

type Target = Exclude<ClaimStatus, 'REPORTED'>;

interface ActionMeta {
  label: (from: ClaimStatus) => string;
  icon: IconName;
  variant: 'dark' | 'primary' | 'ghost' | 'secondary';
  danger?: boolean;
  title: string;
  description: string;
}

const ACTIONS: Record<Target, ActionMeta> = {
  UNDER_ANALYSIS: {
    label: (from) => (from === 'PENDING_DOCUMENTS' ? 'Documentos entregues' : 'Iniciar regulação'),
    icon: 'lucide:scan-search',
    variant: 'dark',
    title: 'Em regulação',
    description: 'A seguradora está analisando o sinistro.',
  },
  PENDING_DOCUMENTS: {
    label: () => 'Pedir documentos',
    icon: 'lucide:file-text',
    variant: 'secondary',
    title: 'Documentos pendentes',
    description: 'A seguradora pediu documentos; descreva o que falta na nota.',
  },
  APPROVED: {
    label: () => 'Aprovar',
    icon: 'lucide:thumbs-up',
    variant: 'dark',
    title: 'Sinistro aprovado',
    description: 'Registre o valor aprovado pela seguradora e a franquia, se houver.',
  },
  DENIED: {
    label: () => 'Negar',
    icon: 'lucide:thumbs-down',
    variant: 'ghost',
    danger: true,
    title: 'Sinistro negado',
    description: 'Registre o motivo informado pela seguradora.',
  },
  PAID: {
    label: () => 'Registrar indenização',
    icon: 'lucide:banknote',
    variant: 'primary',
    title: 'Indenização paga',
    description: 'O valor pago não pode passar do aprovado.',
  },
  CLOSED: {
    label: () => 'Encerrar',
    icon: 'lucide:check-check',
    variant: 'dark',
    title: 'Encerrar sinistro',
    description: 'Depois de encerrado, o sinistro só aceita notas.',
  },
  WITHDRAWN: {
    label: () => 'Desistência',
    icon: 'lucide:undo-2',
    variant: 'ghost',
    danger: true,
    title: 'Desistência do cliente',
    description: 'O sinistro é encerrado sem indenização. Explique na nota.',
  },
};

/** Ordem dos botões: os negativos à esquerda, o avanço principal à direita. */
const ORDER: Target[] = [
  'WITHDRAWN',
  'DENIED',
  'PENDING_DOCUMENTS',
  'UNDER_ANALYSIS',
  'APPROVED',
  'PAID',
  'CLOSED',
];

type Values = Record<string, string>;

function TransitionDialog({
  claim,
  target,
  onClose,
}: {
  claim: ClaimResponse;
  target: Target;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const formId = useId();
  const today = todayDateOnly();
  const meta = ACTIONS[target];
  const [values, setValues] = useState<Values>({
    note: '',
    approvedAmount: claim.claimedAmount ?? '',
    deductibleAmount: '',
    deniedReason: '',
    paidAmount: claim.approvedAmount ?? '',
    paidDate: today,
  });
  const [errors, setErrors] = useState<Values>({});

  const set = (name: string, value: string) => {
    setValues((v) => ({ ...v, [name]: value }));
    setErrors((e) => ({ ...e, [name]: '' }));
  };

  const mutation = useMutation({
    mutationFn: (body: ClaimStatusBody) =>
      api<ClaimResponse>(`/claims/${claim.id}/status`, { method: 'POST', body }),
    onSuccess: async () => {
      await Promise.all(
        [RESOURCES.claims, RESOURCES.policies, RESOURCES.clients].map((name) =>
          queryClient.invalidateQueries({ queryKey: [name] }),
        ),
      );
      toast.success(`Sinistro ${claim.number}: ${CLAIM_STATUS_LABELS[target].toLowerCase()}.`);
      onClose();
    },
    onError: (error) => {
      if (error instanceof ApiError && error.fieldIssues.length > 0) {
        setErrors(Object.fromEntries(error.fieldIssues.map((i) => [i.path, i.message])));
      } else if (error instanceof ApiError && /valor pago/i.test(error.message)) {
        setErrors({ paidAmount: error.message });
      } else if (error instanceof ApiError && /data do pagamento/i.test(error.message)) {
        setErrors({ paidDate: error.message });
      } else {
        toast.error(errorMessage(error));
      }
    },
  });

  const submit = () => {
    const body = blankToUndefined(
      {
        status: target,
        note: values.note,
        ...(target === 'APPROVED'
          ? { approvedAmount: values.approvedAmount, deductibleAmount: values.deductibleAmount }
          : {}),
        ...(target === 'DENIED' ? { deniedReason: values.deniedReason } : {}),
        ...(target === 'PAID' ? { paidAmount: values.paidAmount, paidDate: values.paidDate } : {}),
      } as Record<string, string | undefined>,
      ['note', 'approvedAmount', 'deductibleAmount', 'deniedReason', 'paidAmount', 'paidDate'],
    );
    const parsed = claimStatusBodySchema.safeParse(body);
    if (!parsed.success) {
      const out: Values = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? 'note');
        const empty = !body[key];
        out[key] ||= empty
          ? key === 'note'
            ? 'Escreva a nota.'
            : key === 'deniedReason'
              ? 'Informe o motivo.'
              : 'Preencha este campo.'
          : translateKnownMessage(issue.message);
      }
      setErrors(out);
      return;
    }
    setErrors({});
    mutation.mutate(parsed.data);
  };

  return (
    <Dialog
      open
      onClose={() => {
        if (!mutation.isPending) onClose();
      }}
      title={meta.title}
      description={meta.description}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={mutation.isPending}>
            Voltar
          </Button>
          <Button
            type="submit"
            form={formId}
            variant={meta.danger ? 'danger' : 'dark'}
            icon={meta.icon}
            loading={mutation.isPending}
          >
            Confirmar
          </Button>
        </>
      }
    >
      <form
        id={formId}
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
        className="grid gap-5 sm:grid-cols-2"
      >
        {target === 'APPROVED' && (
          <>
            <Field
              label="Valor aprovado"
              hint={
                claim.claimedAmount ? `Reclamado: ${formatMoney(claim.claimedAmount)}.` : undefined
              }
              error={errors.approvedAmount}
            >
              <MoneyInput
                value={values.approvedAmount}
                onValueChange={(v) => set('approvedAmount', v)}
              />
            </Field>
            <Field label="Franquia" optional error={errors.deductibleAmount}>
              <MoneyInput
                value={values.deductibleAmount}
                onValueChange={(v) => set('deductibleAmount', v)}
              />
            </Field>
          </>
        )}
        {target === 'PAID' && (
          <>
            <Field
              label="Valor pago"
              hint={`Aprovado: ${formatMoney(claim.approvedAmount ?? '0')}.`}
              error={errors.paidAmount}
            >
              <MoneyInput value={values.paidAmount} onValueChange={(v) => set('paidAmount', v)} />
            </Field>
            <Field
              label="Data do pagamento"
              hint={`Entre ${formatDateOnly(claim.occurrenceDate)} e hoje.`}
              error={errors.paidDate}
            >
              <DateInput
                min={claim.occurrenceDate}
                max={today}
                value={values.paidDate}
                onChange={(event) => set('paidDate', event.target.value)}
              />
            </Field>
          </>
        )}
        {target === 'DENIED' && (
          <Field label="Motivo da negativa" error={errors.deniedReason} className="sm:col-span-2">
            <Textarea
              rows={3}
              value={values.deniedReason}
              onChange={(event) => set('deniedReason', event.target.value)}
            />
          </Field>
        )}
        <Field
          label="Nota"
          optional={target !== 'WITHDRAWN'}
          hint="Fica no histórico do sinistro."
          error={errors.note}
          className="sm:col-span-2"
        >
          <Textarea
            rows={3}
            value={values.note}
            onChange={(event) => set('note', event.target.value)}
          />
        </Field>
      </form>
    </Dialog>
  );
}

interface EditValues {
  occurrenceDate: string;
  reportedDate: string;
  description: string;
  location: string;
  claimedAmount: string;
  insurerClaimNumber: string;
}

// Validações das datas (as mesmas da abertura): a mensagem da API aponta o campo.
const DATE_RULES: FieldErrorRule[] = [
  {
    status: 422,
    match: /vigência|coberto na data|cancelamento|data do pagamento/i,
    field: 'occurrenceDate',
  },
  { status: 422, match: /ocorrência\/comunicação/i, field: 'reportedDate' },
];

function EditClaimDialog({ claim, onClose }: { claim: ClaimResponse; onClose: () => void }) {
  const formId = useId();
  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors, isDirty },
  } = useForm<EditValues, unknown, ClaimUpdateBody>({
    resolver: formResolver<EditValues, ClaimUpdateBody>(claimUpdateBodySchema, (values) => ({
      ...values,
      claimedAmount: values.claimedAmount || null,
    })),
    defaultValues: {
      occurrenceDate: claim.occurrenceDate,
      reportedDate: claim.reportedDate,
      description: claim.description,
      location: claim.location ?? '',
      claimedAmount: claim.claimedAmount ?? '',
      insurerClaimNumber: claim.insurerClaimNumber ?? '',
    },
  });

  const mutation = useResourceMutation<ClaimResponse, ClaimUpdateBody>(
    RESOURCES.claims,
    (body) => ({ path: `/claims/${claim.id}`, method: 'PATCH', body }),
    {
      onSuccess: () => {
        toast.success('Sinistro atualizado.');
        onClose();
      },
      onError: (error) =>
        handleFormError(
          error,
          setError,
          [
            'occurrenceDate',
            'reportedDate',
            'description',
            'location',
            'claimedAmount',
            'insurerClaimNumber',
          ],
          DATE_RULES,
        ),
    },
  );

  return (
    <Dialog
      open
      onClose={() => {
        if (!mutation.isPending) onClose();
      }}
      title="Editar sinistro"
      size="lg"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={mutation.isPending}>
            Cancelar
          </Button>
          <Button
            type="submit"
            form={formId}
            variant="dark"
            icon="lucide:check"
            loading={mutation.isPending}
            disabled={!isDirty}
          >
            Salvar
          </Button>
        </>
      }
    >
      <form
        id={formId}
        noValidate
        onSubmit={handleSubmit((body) => mutation.mutate(body))}
        className="grid gap-5 sm:grid-cols-2"
      >
        <Field label="Data da ocorrência" error={errors.occurrenceDate?.message}>
          <DateInput {...register('occurrenceDate')} />
        </Field>
        <Field
          label="Comunicado em"
          hint="Entre a ocorrência e hoje."
          error={errors.reportedDate?.message}
        >
          <DateInput {...register('reportedDate')} />
        </Field>
        <Field
          label="Nº do sinistro na seguradora"
          optional
          error={errors.insurerClaimNumber?.message}
        >
          <Input className="font-mono" autoComplete="off" {...register('insurerClaimNumber')} />
        </Field>
        <Field label="Valor reclamado" optional error={errors.claimedAmount?.message}>
          <Controller
            control={control}
            name="claimedAmount"
            render={({ field }) => (
              <MoneyInput
                value={field.value}
                onValueChange={field.onChange}
                onBlur={field.onBlur}
              />
            )}
          />
        </Field>
        <Field label="Local" optional error={errors.location?.message} className="sm:col-span-2">
          <Input autoComplete="off" {...register('location')} />
        </Field>
        <Field label="Descrição" error={errors.description?.message} className="sm:col-span-2">
          <Textarea rows={5} {...register('description')} />
        </Field>
      </form>
    </Dialog>
  );
}

export function ClaimActions({ claim }: { claim: ClaimResponse }) {
  const { can } = usePermissions();
  const [target, setTarget] = useState<Target | null>(null);
  const [editing, setEditing] = useState(false);
  const canUpdate = can('claim', 'update');
  const finished = CLAIM_FINAL_STATUSES.includes(claim.status);
  const targets = canUpdate ? ORDER.filter((t) => CLAIM_TRANSITIONS[claim.status].includes(t)) : [];

  return (
    <>
      {canUpdate && !finished && (
        <Button variant="ghost" icon="lucide:pencil" onClick={() => setEditing(true)}>
          Editar
        </Button>
      )}
      {targets.map((t) => {
        const meta = ACTIONS[t];
        return (
          <Button
            key={t}
            variant={meta.variant}
            icon={meta.icon}
            onClick={() => setTarget(t)}
            className={
              meta.danger ? 'text-danger-700 hover:bg-danger-50 hover:text-danger-700' : undefined
            }
          >
            {meta.label(claim.status)}
          </Button>
        );
      })}
      {target && <TransitionDialog claim={claim} target={target} onClose={() => setTarget(null)} />}
      {editing && <EditClaimDialog claim={claim} onClose={() => setEditing(false)} />}
    </>
  );
}
