'use client';

// Modal do botão "Gerar apólice" (PRD, seções 8.8.1 e 12.5): número da apólice e data de emissão.
// A rota é idempotente: 201 = apólice criada agora; 200 = a proposta já tinha apólice (o corpo é
// ignorado). Nos dois casos a tela segue para o detalhe da apólice.
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useId } from 'react';
import { useForm } from 'react-hook-form';
import {
  createPolicyFromProposalBodySchema,
  type CreatePolicyFromProposalBody,
  type PolicyResponse,
} from '@brokia/shared';
import { DateInput } from '@/components/forms/date-input';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { toast } from '@/components/ui/toast';
import { apiWithStatus } from '@/lib/api-client';
import { handleFormError, type FieldErrorRule } from '@/lib/form-errors';
import { formResolver } from '@/lib/form-resolver';
import { formatMoney, todayDateOnly } from '@/lib/format';
import { RESOURCES } from '@/lib/query-client';

const FIELDS = ['policyNumber', 'issueDate'] as const;

// 409/422 sem `details`: a mensagem (já traduzida) indica o campo.
const ERROR_RULES: FieldErrorRule[] = [
  { status: 409, match: /número de apólice/i, field: 'policyNumber' },
  { status: 422, match: /emissão/i, field: 'issueDate' },
];

export interface GeneratePolicyDialogProps {
  open: boolean;
  onClose: () => void;
  proposal: {
    id: string;
    number: string;
    insurerProposalNumber: string | null;
    totalPremium: string;
    installmentsCount: number;
  };
}

export function GeneratePolicyDialog({ open, onClose, proposal }: GeneratePolicyDialogProps) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const formId = useId();
  const {
    register,
    handleSubmit,
    setError,
    reset,
    formState: { errors },
  } = useForm<CreatePolicyFromProposalBody>({
    resolver: formResolver<CreatePolicyFromProposalBody>(createPolicyFromProposalBodySchema),
    defaultValues: { policyNumber: '', issueDate: todayDateOnly() },
  });

  const mutation = useMutation({
    mutationFn: (body: CreatePolicyFromProposalBody) =>
      apiWithStatus<PolicyResponse>(`/proposals/${proposal.id}/policy`, { method: 'POST', body }),
    onSuccess: async ({ status, data }) => {
      await Promise.all(
        [RESOURCES.proposals, RESOURCES.policies, RESOURCES.clients].map((name) =>
          queryClient.invalidateQueries({ queryKey: [name] }),
        ),
      );
      if (status === 201) {
        toast.success({
          title: 'Apólice gerada.',
          description: `Apólice ${data.policyNumber} com ${data.installmentsCount} ${data.installmentsCount === 1 ? 'parcela' : 'parcelas'}.`,
        });
      } else {
        toast.info({
          title: 'Esta proposta já tinha apólice.',
          description: `Abrindo a apólice ${data.policyNumber}, gerada antes.`,
        });
      }
      onClose();
      reset();
      router.push(`/policies/${data.id}`);
    },
    onError: (error) => handleFormError(error, setError, FIELDS, ERROR_RULES),
  });

  const close = () => {
    if (mutation.isPending) return;
    onClose();
  };

  return (
    <Dialog
      open={open}
      onClose={close}
      title="Gerar apólice"
      description={
        <>
          A proposta <span className="font-mono text-forest-950">{proposal.number}</span> vira
          apólice vigente, com os itens, as coberturas e {proposal.installmentsCount}{' '}
          {proposal.installmentsCount === 1 ? 'parcela' : 'parcelas'} de um total de{' '}
          <span className="font-mono text-forest-950">{formatMoney(proposal.totalPremium)}</span>.
          Os percentuais de comissão ficam congelados.
        </>
      }
      footer={
        <>
          <Button variant="ghost" onClick={close} disabled={mutation.isPending}>
            Cancelar
          </Button>
          <Button
            type="submit"
            form={formId}
            variant="primary"
            icon="lucide:shield-check"
            loading={mutation.isPending}
          >
            Gerar apólice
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
        <Field
          label="Número da apólice"
          hint="Como consta no documento da seguradora."
          error={errors.policyNumber?.message}
          className="sm:col-span-2"
        >
          <Input
            autoComplete="off"
            className="font-mono"
            maxLength={40}
            placeholder={proposal.insurerProposalNumber ?? 'Ex.: 0102.031.442'}
            {...register('policyNumber')}
          />
        </Field>
        <Field label="Data de emissão" error={errors.issueDate?.message}>
          <DateInput max={todayDateOnly()} {...register('issueDate')} />
        </Field>
      </form>
    </Dialog>
  );
}
