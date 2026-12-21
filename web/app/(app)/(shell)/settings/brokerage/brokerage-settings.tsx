'use client';

// Dados da corretora (PRD, seções 8.1 e 9.2): GET/PATCH /brokerages/current. CNPJ, plano e status
// não mudam por aqui (a API recusa). Quem não tem `organization:update` só consulta.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Controller, useForm } from 'react-hook-form';
import {
  brokerageUpdateBodySchema,
  PLANS,
  type BrokerageResponse,
  type BrokerageUpdateBody,
} from '@brokia/shared';
import { PhoneInput, ZipCodeInput } from '@/components/forms/masked-input';
import { DetailError, DetailSkeleton } from '@/components/layout/detail-states';
import { PageHeader } from '@/components/layout/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { DetailList } from '@/components/ui/detail-list';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { toast } from '@/components/ui/toast';
import { usePermissions } from '@/hooks/use-permissions';
import { api } from '@/lib/api-client';
import { handleFormError } from '@/lib/form-errors';
import { formResolver } from '@/lib/form-resolver';
import { formatDate, formatDocument, formatPhone, formatZipCode } from '@/lib/format';
import { UF_OPTIONS } from '@/lib/options';
import { queryKeys } from '@/lib/query-client';

interface BrokerageFormValues {
  legalName: string;
  tradeName: string;
  susepCode: string;
  email: string;
  phone: string;
  zipCode: string;
  street: string;
  number: string;
  complement: string;
  district: string;
  city: string;
  state: string;
}

const FIELDS = Object.keys({
  legalName: 1,
  tradeName: 1,
  susepCode: 1,
  email: 1,
  phone: 1,
  zipCode: 1,
  street: 1,
  number: 1,
  complement: 1,
  district: 1,
  city: 1,
  state: 1,
} satisfies Record<keyof BrokerageFormValues, 1>);

function toValues(b: BrokerageResponse): BrokerageFormValues {
  return {
    legalName: b.legalName,
    tradeName: b.tradeName ?? '',
    susepCode: b.susepCode ?? '',
    email: b.email ?? '',
    phone: b.phone ?? '',
    zipCode: b.zipCode ?? '',
    street: b.street ?? '',
    number: b.number ?? '',
    complement: b.complement ?? '',
    district: b.district ?? '',
    city: b.city ?? '',
    state: b.state ?? '',
  };
}

function planName(code: BrokerageResponse['plan']) {
  return PLANS.find((plan) => plan.code === code)?.name ?? code;
}

function formatAddress(b: BrokerageResponse): string | null {
  const line = [b.street, b.number, b.complement].filter(Boolean).join(', ');
  const place = [b.district, [b.city, b.state].filter(Boolean).join('/')].filter(Boolean);
  const parts = [line, ...place, b.zipCode && `CEP ${formatZipCode(b.zipCode)}`].filter(Boolean);
  return parts.length ? parts.join(' · ') : null;
}

function BrokerageForm({ brokerage }: { brokerage: BrokerageResponse }) {
  const queryClient = useQueryClient();
  const {
    register,
    control,
    handleSubmit,
    setError,
    reset,
    formState: { errors, isDirty },
  } = useForm<BrokerageFormValues, unknown, BrokerageUpdateBody>({
    resolver: formResolver<BrokerageFormValues, BrokerageUpdateBody>(brokerageUpdateBodySchema),
    defaultValues: toValues(brokerage),
  });

  const mutation = useMutation({
    mutationFn: (body: BrokerageUpdateBody) =>
      api<BrokerageResponse>('/brokerages/current', { method: 'PATCH', body }),
    onSuccess: async (data) => {
      queryClient.setQueryData(queryKeys.brokerage, data);
      reset(toValues(data));
      // O nome da corretora aparece no shell (GET /me).
      await queryClient.invalidateQueries({ queryKey: queryKeys.me });
      toast.success('Dados da corretora atualizados.');
    },
    onError: (error) => handleFormError(error, setError, FIELDS),
  });

  return (
    <form
      onSubmit={handleSubmit((body) => mutation.mutate(body))}
      noValidate
      className="flex flex-col gap-6"
    >
      <Card>
        <CardHeader
          title="Identificação"
          description="Como a corretora aparece nas telas, nos e-mails e nos relatórios."
        />
        <div className="flex flex-col gap-5">
          <Field label="Razão social" error={errors.legalName?.message}>
            <Input autoComplete="organization" {...register('legalName')} />
          </Field>
          <div className="grid gap-5 md:grid-cols-2">
            <Field
              label="Nome fantasia"
              optional
              hint="Sem ele, as telas usam a razão social."
              error={errors.tradeName?.message}
            >
              <Input {...register('tradeName')} />
            </Field>
            <Field label="Código SUSEP" optional error={errors.susepCode?.message}>
              <Input className="font-mono" {...register('susepCode')} />
            </Field>
          </div>
          <div className="grid gap-5 md:grid-cols-2">
            <Field label="E-mail" optional error={errors.email?.message}>
              <Input type="email" icon="lucide:mail" autoComplete="email" {...register('email')} />
            </Field>
            <Field label="Telefone" optional error={errors.phone?.message}>
              <Controller
                control={control}
                name="phone"
                render={({ field }) => (
                  <PhoneInput
                    value={field.value}
                    onValueChange={field.onChange}
                    onBlur={field.onBlur}
                  />
                )}
              />
            </Field>
          </div>
        </div>
      </Card>

      <Card>
        <CardHeader title="Endereço" />
        <div className="flex flex-col gap-5">
          <div className="grid gap-5 md:grid-cols-[12rem_1fr]">
            <Field label="CEP" optional error={errors.zipCode?.message}>
              <Controller
                control={control}
                name="zipCode"
                render={({ field }) => (
                  <ZipCodeInput
                    value={field.value}
                    onValueChange={field.onChange}
                    onBlur={field.onBlur}
                  />
                )}
              />
            </Field>
            <Field label="Logradouro" optional error={errors.street?.message}>
              <Input autoComplete="address-line1" {...register('street')} />
            </Field>
          </div>
          <div className="grid gap-5 md:grid-cols-[10rem_1fr]">
            <Field label="Número" optional error={errors.number?.message}>
              <Input {...register('number')} />
            </Field>
            <Field label="Complemento" optional error={errors.complement?.message}>
              <Input autoComplete="address-line2" {...register('complement')} />
            </Field>
          </div>
          <div className="grid gap-5 md:grid-cols-[1fr_1fr_8rem]">
            <Field label="Bairro" optional error={errors.district?.message}>
              <Input {...register('district')} />
            </Field>
            <Field label="Cidade" optional error={errors.city?.message}>
              <Input autoComplete="address-level2" {...register('city')} />
            </Field>
            <Field label="UF" optional error={errors.state?.message}>
              <Select options={[{ value: '', label: '—' }, ...UF_OPTIONS]} {...register('state')} />
            </Field>
          </div>
        </div>
      </Card>

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Button
          type="button"
          variant="ghost"
          disabled={!isDirty || mutation.isPending}
          onClick={() => reset(toValues(brokerage))}
        >
          Descartar alterações
        </Button>
        <Button
          type="submit"
          variant="dark"
          icon="lucide:check"
          loading={mutation.isPending}
          disabled={!isDirty}
        >
          Salvar alterações
        </Button>
      </div>
    </form>
  );
}

function BrokerageView({ brokerage }: { brokerage: BrokerageResponse }) {
  return (
    <Card>
      <CardHeader title="Dados cadastrais" />
      <DetailList
        items={[
          { label: 'Razão social', value: brokerage.legalName, wide: true },
          { label: 'Nome fantasia', value: brokerage.tradeName },
          { label: 'Código SUSEP', value: brokerage.susepCode, mono: true },
          { label: 'E-mail', value: brokerage.email },
          { label: 'Telefone', value: formatPhone(brokerage.phone), mono: true },
          { label: 'Endereço', value: formatAddress(brokerage), wide: true },
        ]}
      />
    </Card>
  );
}

function SummaryCard({ brokerage }: { brokerage: BrokerageResponse }) {
  return (
    <aside className="relative overflow-hidden rounded-panel bg-forest-950 p-8 text-white">
      <div aria-hidden className="bg-grid-dark pointer-events-none absolute inset-0 opacity-60" />
      <div
        aria-hidden
        className="pointer-events-none absolute -top-24 -right-16 size-72 rounded-full bg-emerald-500/15 blur-[90px]"
      />
      <div className="relative">
        <p className="text-[10px] font-semibold tracking-widest text-forest-300 uppercase">
          Corretora
        </p>
        <h2 className="mt-2 font-display text-2xl font-light tracking-tight wrap-break-word">
          {brokerage.name}
        </h2>
        <div className="mt-4 flex flex-wrap gap-2">
          <Badge tone="solid">Plano {planName(brokerage.plan)}</Badge>
          {brokerage.status === 'SUSPENDED' && <Badge tone="danger">Suspensa</Badge>}
        </div>
        <dl className="mt-8 flex flex-col gap-5 border-t border-white/10 pt-6">
          <div>
            <dt className="text-[10px] font-semibold tracking-widest text-forest-300 uppercase">
              CNPJ
            </dt>
            <dd className="mt-1 font-mono text-sm">{formatDocument(brokerage.cnpj)}</dd>
          </div>
          <div>
            <dt className="text-[10px] font-semibold tracking-widest text-forest-300 uppercase">
              Na Brokia desde
            </dt>
            <dd className="mt-1 font-mono text-sm">{formatDate(brokerage.createdAt)}</dd>
          </div>
        </dl>
        <p className="mt-8 border-t border-white/10 pt-6 text-xs leading-relaxed text-white/70">
          O CNPJ identifica a corretora na plataforma e não pode ser alterado. Para mudar de plano,
          fale com o suporte.
        </p>
      </div>
    </aside>
  );
}

export function BrokerageSettings() {
  const { can } = usePermissions();
  const query = useQuery({
    queryKey: queryKeys.brokerage,
    queryFn: ({ signal }) => api<BrokerageResponse>('/brokerages/current', { signal }),
  });

  if (query.isPending) return <DetailSkeleton />;
  if (query.isError) {
    return (
      <DetailError
        error={query.error}
        backHref="/dashboard"
        backLabel="Voltar ao dashboard"
        onRetry={() => query.refetch()}
      />
    );
  }
  const brokerage = query.data;
  const canEdit = can('organization', 'update');

  return (
    <div className="animate-rise">
      <PageHeader
        eyebrow="Configurações"
        title={
          <>
            Dados da <span className="text-forest-800">corretora</span>
          </>
        }
        description={
          canEdit
            ? 'Razão social, contato e endereço usados nos documentos e comunicações.'
            : 'Dados cadastrais da corretora. Só o proprietário e os administradores alteram.'
        }
      />
      <div className="grid items-start gap-6 lg:grid-cols-[1fr_22rem]">
        {canEdit ? (
          <BrokerageForm key={brokerage.updatedAt} brokerage={brokerage} />
        ) : (
          <BrokerageView brokerage={brokerage} />
        )}
        <SummaryCard brokerage={brokerage} />
      </div>
    </div>
  );
}
