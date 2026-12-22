'use client';

// Modais do detalhe da apólice: cancelar (PRD, seção 8.8.3: data dentro da vigência, motivo e
// prêmio líquido restituído pela seguradora) e editar observações (PATCH { notes }).
import { useId } from 'react';
import { Controller, useForm } from 'react-hook-form';
import {
  policyCancelBodySchema,
  policyUpdateBodySchema,
  type PolicyCancelBody,
  type PolicyResponse,
  type PolicyUpdateBody,
} from '@brokia/shared';
import { DateInput } from '@/components/forms/date-input';
import { MoneyInput } from '@/components/forms/money-input';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Textarea } from '@/components/ui/textarea';
import { toast } from '@/components/ui/toast';
import { useResourceMutation } from '@/hooks/use-resource';
import { handleFormError, type FieldErrorRule } from '@/lib/form-errors';
import { formResolver } from '@/lib/form-resolver';
import { formatTerm, todayDateOnly } from '@/lib/format';
import { RESOURCES } from '@/lib/query-client';

const CANCEL_FIELDS = ['cancellationDate', 'reason', 'refundNetPremium'] as const;
const CANCEL_RULES: FieldErrorRule[] = [
  { status: 422, match: /data de cancelamento/i, field: 'cancellationDate' },
  { status: 422, match: /restituição/i, field: 'refundNetPremium' },
];

export function CancelPolicyDialog({
  open,
  onClose,
  policy,
}: {
  open: boolean;
  onClose: () => void;
  policy: PolicyResponse;
}) {
  const formId = useId();
  const today = todayDateOnly();
  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<PolicyCancelBody>({
    resolver: formResolver<PolicyCancelBody>(policyCancelBodySchema),
    defaultValues: {
      // Hoje, limitado à vigência (apólice "a iniciar" ou já vencida).
      cancellationDate:
        today < policy.startDate
          ? policy.startDate
          : today > policy.endDate
            ? policy.endDate
            : today,
      reason: '',
      refundNetPremium: '0',
    },
  });

  const mutation = useResourceMutation<PolicyResponse, PolicyCancelBody>(
    RESOURCES.policies,
    (body) => ({ path: `/policies/${policy.id}/cancel`, method: 'POST', body }),
    {
      // Restituição > 0 gera o estorno da comissão e dos repasses.
      alsoInvalidate: [RESOURCES.clients, RESOURCES.commissions, RESOURCES.commissionSplits],
      onSuccess: () => {
        toast.success({
          title: 'Apólice cancelada.',
          description:
            'As parcelas em aberto foram canceladas junto. Havendo restituição, a comissão foi estornada.',
        });
        onClose();
      },
      onError: (error) => handleFormError(error, setError, CANCEL_FIELDS, CANCEL_RULES),
    },
  );

  const close = () => {
    if (!mutation.isPending) onClose();
  };

  return (
    <Dialog
      open={open}
      onClose={close}
      title="Cancelar apólice?"
      description={
        <>
          As parcelas pendentes e vencidas são canceladas e a renovação em aberto é encerrada.
          Sinistros com ocorrência antes do cancelamento continuam valendo. Vigência:{' '}
          <span className="font-mono">{formatTerm(policy.startDate, policy.endDate)}</span>.
        </>
      }
      footer={
        <>
          <Button variant="ghost" onClick={close} disabled={mutation.isPending}>
            Voltar
          </Button>
          <Button
            type="submit"
            form={formId}
            variant="danger"
            icon="lucide:ban"
            loading={mutation.isPending}
          >
            Cancelar apólice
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
        <Field label="Data do cancelamento" error={errors.cancellationDate?.message}>
          <DateInput
            min={policy.startDate}
            max={policy.endDate}
            {...register('cancellationDate')}
          />
        </Field>
        <Field
          label="Prêmio líquido restituído"
          hint="Do extrato da seguradora; 0 sem restituição."
          error={errors.refundNetPremium?.message}
        >
          <Controller
            control={control}
            name="refundNetPremium"
            render={({ field }) => (
              <MoneyInput
                value={field.value}
                onValueChange={(v) => field.onChange(v || '0')}
                onBlur={field.onBlur}
              />
            )}
          />
        </Field>
        <Field label="Motivo" error={errors.reason?.message} className="sm:col-span-2">
          <Textarea rows={3} {...register('reason')} />
        </Field>
      </form>
    </Dialog>
  );
}

export function PolicyNotesDialog({
  open,
  onClose,
  policy,
}: {
  open: boolean;
  onClose: () => void;
  policy: PolicyResponse;
}) {
  const formId = useId();
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isDirty },
  } = useForm<{ notes: string }, unknown, PolicyUpdateBody>({
    resolver: formResolver<{ notes: string }, PolicyUpdateBody>(policyUpdateBodySchema),
    defaultValues: { notes: policy.notes ?? '' },
  });

  const mutation = useResourceMutation<PolicyResponse, PolicyUpdateBody>(
    RESOURCES.policies,
    (body) => ({ path: `/policies/${policy.id}`, method: 'PATCH', body }),
    {
      onSuccess: () => {
        toast.success('Observações salvas.');
        onClose();
      },
      onError: (error) => handleFormError(error, setError, ['notes']),
    },
  );

  return (
    <Dialog
      open={open}
      onClose={() => {
        if (!mutation.isPending) onClose();
      }}
      title="Observações da apólice"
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
      <form id={formId} noValidate onSubmit={handleSubmit((body) => mutation.mutate(body))}>
        <Field label="Observações internas" optional error={errors.notes?.message}>
          <Textarea rows={6} {...register('notes')} />
        </Field>
      </form>
    </Dialog>
  );
}
