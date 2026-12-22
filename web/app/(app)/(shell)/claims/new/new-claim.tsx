'use client';

// Abertura de sinistro (jornada J5; PRD, seção 8.10). Com `?policyId=` (botão da apólice) a
// apólice já vem escolhida; pelo menu, o primeiro passo é escolher a apólice. O sinistro sempre
// se refere a um item coberto da apólice. As 7 validações são da API: os erros de vigência e de
// datas voltam no campo certo (item, ocorrência ou comunicação).
import { useQueryClient } from '@tanstack/react-query';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import {
  claimCreateBodySchema,
  type ClaimCreateBody,
  type ClaimResponse,
  type PolicyResponse,
} from '@brokia/shared';
import { DateInput } from '@/components/forms/date-input';
import { MoneyInput } from '@/components/forms/money-input';
import { PolicyItemChoice } from '@/components/domain/post-sale/policy-item-choice';
import { PolicyPanel } from '@/components/domain/post-sale/policy-panel';
import { PolicyStep } from '@/components/domain/post-sale/policy-step';
import { BackLink, DetailError, DetailSkeleton, NoAccess } from '@/components/layout/detail-states';
import { PageHeader } from '@/components/layout/page-header';
import { Badge } from '@/components/ui/badge';
import { Button, ButtonLink } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { toast } from '@/components/ui/toast';
import { usePermissions } from '@/hooks/use-permissions';
import { useResourceDetail } from '@/hooks/use-resource';
import { api } from '@/lib/api-client';
import { ApiError } from '@/lib/api-error';
import { handleFormError, type FieldErrorRule } from '@/lib/form-errors';
import { blankToUndefined, formResolver } from '@/lib/form-resolver';
import { formatDateOnly, formatTerm, todayDateOnly } from '@/lib/format';
import { RESOURCES } from '@/lib/query-client';

type ClaimFormValues = {
  policyId: string;
  policyItemId: string;
  occurrenceDate: string;
  reportedDate: string;
  description: string;
  location: string;
  claimedAmount: string;
  insurerClaimNumber: string;
};

const FIELDS = [
  'policyItemId',
  'occurrenceDate',
  'reportedDate',
  'description',
  'location',
  'claimedAmount',
  'insurerClaimNumber',
] as const;

// Validações 2 a 5 da seção 8.10: item da apólice → item; vigência, cobertura do item na data e
// cancelamento → data de ocorrência. A 6 (datas) é resolvida em `onError`.
const RULES: FieldErrorRule[] = [
  { status: 422, match: /item informado/i, field: 'policyItemId' },
  { status: 422, match: /vigência|coberto na data|cancelamento/i, field: 'occurrenceDate' },
];

function ClaimForm({ policy }: { policy: PolicyResponse }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const today = todayDateOnly();
  const [pending, setPending] = useState(false);
  const maxOccurrence = policy.endDate < today ? policy.endDate : today;

  const {
    register,
    control,
    handleSubmit,
    setError,
    getValues,
    formState: { errors },
  } = useForm<ClaimFormValues, unknown, ClaimCreateBody>({
    resolver: formResolver<ClaimFormValues, ClaimCreateBody>(claimCreateBodySchema, (values) =>
      blankToUndefined(values, [
        'policyItemId',
        'occurrenceDate',
        'reportedDate',
        'location',
        'claimedAmount',
        'insurerClaimNumber',
      ]),
    ),
    defaultValues: {
      policyId: policy.id,
      policyItemId: policy.items.length === 1 ? (policy.items[0]?.id ?? '') : '',
      occurrenceDate: '',
      reportedDate: today,
      description: '',
      location: '',
      claimedAmount: '',
      insurerClaimNumber: '',
    },
  });

  const onSubmit = async (body: ClaimCreateBody) => {
    setPending(true);
    try {
      const saved = await api<ClaimResponse>('/claims', { method: 'POST', body });
      await Promise.all(
        [RESOURCES.claims, RESOURCES.policies, RESOURCES.clients].map((name) =>
          queryClient.invalidateQueries({ queryKey: [name] }),
        ),
      );
      toast.success({
        title: 'Sinistro aberto.',
        description: `${saved.number}: anexe os documentos e acompanhe a regulação.`,
      });
      router.push(`/claims/${saved.id}`);
    } catch (error) {
      // Validação 6: comunicação fora do intervalo → campo da comunicação; senão a ocorrência.
      if (error instanceof ApiError && error.status === 422 && /comunicação/i.test(error.message)) {
        const { occurrenceDate, reportedDate } = getValues();
        const reportedWrong =
          !!reportedDate && (reportedDate > today || reportedDate < occurrenceDate);
        setError(
          reportedWrong ? 'reportedDate' : 'occurrenceDate',
          { type: 'server', message: error.message },
          { shouldFocus: true },
        );
      } else {
        handleFormError(error, setError, FIELDS, RULES);
      }
    } finally {
      setPending(false);
    }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="flex flex-col gap-6">
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem] xl:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="flex min-w-0 flex-col gap-6">
          <Card>
            <CardHeader
              title="Item sinistrado"
              description="O sinistro sempre se refere a um item coberto desta apólice."
            />
            <Controller
              control={control}
              name="policyItemId"
              render={({ field }) => (
                <PolicyItemChoice
                  label="Item coberto"
                  items={policy.items}
                  value={field.value || null}
                  onChange={field.onChange}
                  error={errors.policyItemId?.message}
                  badge={(item) =>
                    item.status === 'EXCLUDED' ? (
                      <span>
                        <Badge tone="danger">Excluído em {formatDateOnly(item.excludedAt)}</Badge>
                      </span>
                    ) : null
                  }
                />
              )}
            />
          </Card>

          <Card>
            <CardHeader
              title="Ocorrência"
              description="A ocorrência deve estar na vigência e quando o item estava coberto."
            />
            <div className="grid gap-5 sm:grid-cols-2">
              <Field
                label="Data da ocorrência"
                hint={`Vigência: ${formatTerm(policy.startDate, policy.endDate)}.`}
                error={errors.occurrenceDate?.message}
              >
                <DateInput
                  min={policy.startDate}
                  max={maxOccurrence}
                  {...register('occurrenceDate')}
                />
              </Field>
              <Field
                label="Data da comunicação"
                hint="Quando o cliente avisou; entre a ocorrência e hoje."
                error={errors.reportedDate?.message}
              >
                <DateInput max={today} {...register('reportedDate')} />
              </Field>
              <Field
                label="Local"
                optional
                error={errors.location?.message}
                className="sm:col-span-2"
              >
                <Input autoComplete="off" {...register('location')} />
              </Field>
              <Field
                label="Descrição"
                hint="O que aconteceu, com as circunstâncias relatadas pelo cliente."
                error={errors.description?.message}
                className="sm:col-span-2"
              >
                <Textarea rows={5} {...register('description')} />
              </Field>
            </div>
          </Card>

          <Card>
            <CardHeader title="Seguradora" />
            <div className="grid gap-5 sm:grid-cols-2">
              <Field
                label="Valor reclamado"
                optional
                hint="Estimativa do prejuízo informada pelo cliente."
                error={errors.claimedAmount?.message}
              >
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
              <Field
                label="Nº do sinistro na seguradora"
                optional
                error={errors.insurerClaimNumber?.message}
              >
                <Input
                  className="font-mono"
                  autoComplete="off"
                  {...register('insurerClaimNumber')}
                />
              </Field>
            </div>
          </Card>
        </div>

        <div className="lg:sticky lg:top-24">
          <PolicyPanel
            policy={policy}
            note="Depois de aberto, anexe fotos, boletim de ocorrência e orçamentos no detalhe do sinistro."
          />
        </div>
      </div>

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <ButtonLink href={`/policies/${policy.id}?tab=claims`} variant="ghost">
          Cancelar
        </ButtonLink>
        <Button type="submit" variant="dark" icon="lucide:siren" loading={pending}>
          Abrir sinistro
        </Button>
      </div>
    </form>
  );
}

export function NewClaim() {
  const { can } = usePermissions();
  const policyId = useSearchParams().get('policyId');
  const policy = useResourceDetail<PolicyResponse>(RESOURCES.policies, policyId);

  if (!can('claim', 'create')) return <NoAccess />;
  if (policyId && policy.isPending) return <DetailSkeleton />;
  if (policyId && policy.isError) {
    return (
      <DetailError
        error={policy.error}
        backHref="/claims"
        backLabel="Voltar aos sinistros"
        onRetry={() => policy.refetch()}
      />
    );
  }

  const p = policy.data;
  return (
    <div className="animate-rise">
      <BackLink href={p ? `/policies/${p.id}?tab=claims` : '/claims'}>
        {p ? <span className="font-mono">{p.policyNumber}</span> : 'Sinistros'}
      </BackLink>
      <PageHeader
        eyebrow="Pós-venda"
        title={
          <>
            Abrir <span className="text-forest-800">sinistro</span>
          </>
        }
        description="Registre a comunicação do cliente; a regulação segue no detalhe do sinistro."
      />
      {p ? (
        <ClaimForm policy={p} />
      ) : (
        <PolicyStep description="Escolha a apólice do item sinistrado. Apólices vencidas e renovadas aceitam sinistro com ocorrência na vigência." />
      )}
    </div>
  );
}
