'use client';

// Formulário de cliente PF/PJ (PRD, seções 8.3 e 12.3), para cadastro e edição. Valida o formato
// com os schemas de @brokia/shared; regras (CPF/CNPJ único, produtor responsável) são da API e
// voltam para o campo. Na edição, tipo e documento não mudam.
import { useRouter } from 'next/navigation';
import { Controller, useForm, useWatch } from 'react-hook-form';
import {
  clientCreateBodySchema,
  clientUpdateBodySchema,
  type ClientCreateBody,
  type ClientResponse,
  type ClientUpdateBody,
  type PersonType,
} from '@brokia/shared';
import { AsyncSelect } from '@/components/forms/async-select';
import { DateInput } from '@/components/forms/date-input';
import { DocumentInput } from '@/components/forms/document-input';
import { PhoneInput, ZipCodeInput } from '@/components/forms/masked-input';
import { loadPartners, partnerOption } from '@/components/domain/option-loaders';
import { Button, ButtonLink } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Segmented } from '@/components/ui/segmented';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { toast } from '@/components/ui/toast';
import { useMeData } from '@/hooks/use-me';
import { useResourceMutation } from '@/hooks/use-resource';
import { formResolver } from '@/lib/form-resolver';
import { handleFormError, type FieldErrorRule } from '@/lib/form-errors';
import { formatPersonDocument } from '@/lib/format';
import { UF_OPTIONS } from '@/lib/options';
import { RESOURCES } from '@/lib/query-client';

interface ClientFormValues {
  type: PersonType;
  name: string;
  document: string;
  tradeName: string;
  stateRegistration: string;
  birthDate: string;
  occupation: string;
  email: string;
  phone: string;
  mobile: string;
  zipCode: string;
  street: string;
  number: string;
  complement: string;
  district: string;
  city: string;
  state: string;
  producerId: string | null;
  notes: string;
}

const FIELDS = [
  'type',
  'name',
  'document',
  'tradeName',
  'stateRegistration',
  'birthDate',
  'occupation',
  'email',
  'phone',
  'mobile',
  'zipCode',
  'street',
  'number',
  'complement',
  'district',
  'city',
  'state',
  'producerId',
  'notes',
] as const;

const ERROR_RULES: FieldErrorRule[] = [
  { status: 409, field: 'document' },
  { status: 422, match: /produtor/i, field: 'producerId' },
];

function toFormValues(client: ClientResponse | undefined): ClientFormValues {
  return {
    type: client?.type ?? 'INDIVIDUAL',
    name: client?.name ?? '',
    document: client?.document ?? '',
    tradeName: client?.tradeName ?? '',
    stateRegistration: client?.stateRegistration ?? '',
    birthDate: client?.birthDate ?? '',
    occupation: client?.occupation ?? '',
    email: client?.email ?? '',
    phone: client?.phone ?? '',
    mobile: client?.mobile ?? '',
    zipCode: client?.zipCode ?? '',
    street: client?.street ?? '',
    number: client?.number ?? '',
    complement: client?.complement ?? '',
    district: client?.district ?? '',
    city: client?.city ?? '',
    state: client?.state ?? '',
    producerId: client?.producer?.id ?? null,
    notes: client?.notes ?? '',
  };
}

/**
 * Corpo enviado: campos do outro tipo vão vazios (D-101); produtor logado não escolhe produtor
 * (a API o define); na edição saem `type` e `document`.
 */
function cleanValues(values: ClientFormValues, editing: boolean, isProducer: boolean) {
  const { type, document, producerId, ...rest } = values;
  const body: Record<string, unknown> = { ...rest };
  if (type === 'INDIVIDUAL') {
    body.tradeName = null;
    body.stateRegistration = null;
  } else {
    body.birthDate = null;
  }
  if (!isProducer) body.producerId = producerId;
  return editing ? body : { type, document, ...body };
}

export function ClientForm({ client }: { client?: ClientResponse }) {
  const router = useRouter();
  const me = useMeData();
  const editing = !!client;
  const isProducer = me.role === 'producer';
  const isAgent = me.role === 'agent';

  const {
    register,
    control,
    handleSubmit,
    setError,
    setValue,
    formState: { errors, isDirty },
  } = useForm<ClientFormValues, unknown, ClientCreateBody | ClientUpdateBody>({
    resolver: formResolver<ClientFormValues, ClientCreateBody | ClientUpdateBody>(
      editing ? clientUpdateBodySchema : clientCreateBodySchema,
      (values) => cleanValues(values, editing, isProducer),
    ),
    defaultValues: toFormValues(client),
  });
  const type = useWatch({ control, name: 'type' });
  const isCompany = type === 'COMPANY';

  const mutation = useResourceMutation<ClientResponse, ClientCreateBody | ClientUpdateBody>(
    RESOURCES.clients,
    (body) =>
      editing
        ? { path: `/clients/${client.id}`, method: 'PATCH', body }
        : { path: '/clients', method: 'POST', body },
    {
      onSuccess: (saved) => {
        toast.success(editing ? 'Cliente atualizado.' : 'Cliente cadastrado.');
        router.push(`/clients/${saved.id}`);
      },
      onError: (error) => handleFormError(error, setError, FIELDS, ERROR_RULES),
    },
  );

  const cancelHref = editing ? `/clients/${client.id}` : '/clients';

  return (
    <form
      onSubmit={handleSubmit((body) => mutation.mutate(body))}
      noValidate
      className="flex flex-col gap-6"
    >
      <Card>
        <CardHeader
          title="Identificação"
          description={
            editing
              ? 'Tipo de pessoa e documento não mudam depois do cadastro.'
              : 'CPF para pessoa física, CNPJ (inclusive alfanumérico) para jurídica.'
          }
        />
        <div className="flex flex-col gap-5">
          {!editing && (
            <Controller
              control={control}
              name="type"
              render={({ field }) => (
                <Segmented<PersonType>
                  label="Tipo de pessoa"
                  value={field.value}
                  onChange={(value) => {
                    field.onChange(value);
                    setValue('document', '', { shouldDirty: true });
                  }}
                  options={[
                    { value: 'INDIVIDUAL', label: 'Pessoa física' },
                    { value: 'COMPANY', label: 'Pessoa jurídica' },
                  ]}
                  className="self-start"
                />
              )}
            />
          )}
          <div className="grid gap-5 md:grid-cols-2">
            <Field
              label={isCompany ? 'Razão social' : 'Nome completo'}
              error={errors.name?.message}
            >
              <Input autoComplete="off" {...register('name')} />
            </Field>
            <Field label={isCompany ? 'CNPJ' : 'CPF'} error={errors.document?.message}>
              {editing ? (
                <Input
                  value={formatPersonDocument(client.document, client.type)}
                  readOnly
                  disabled
                  className="font-mono"
                />
              ) : (
                <Controller
                  control={control}
                  name="document"
                  render={({ field }) => (
                    <DocumentInput
                      kind={isCompany ? 'cnpj' : 'cpf'}
                      value={field.value}
                      onValueChange={field.onChange}
                      onBlur={field.onBlur}
                      name={field.name}
                    />
                  )}
                />
              )}
            </Field>
            {isCompany ? (
              <>
                <Field label="Nome fantasia" optional error={errors.tradeName?.message}>
                  <Input {...register('tradeName')} />
                </Field>
                <Field
                  label="Inscrição estadual"
                  optional
                  error={errors.stateRegistration?.message}
                >
                  <Input className="font-mono" {...register('stateRegistration')} />
                </Field>
              </>
            ) : (
              <>
                <Field label="Data de nascimento" optional error={errors.birthDate?.message}>
                  <DateInput {...register('birthDate')} />
                </Field>
                <Field label="Profissão" optional error={errors.occupation?.message}>
                  <Input {...register('occupation')} />
                </Field>
              </>
            )}
          </div>
        </div>
      </Card>

      <Card>
        <CardHeader title="Contato" />
        <div className="grid gap-5 md:grid-cols-3">
          <Field label="E-mail" optional error={errors.email?.message} className="md:col-span-3">
            <Input type="email" icon="lucide:mail" autoComplete="off" {...register('email')} />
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
          <Field label="Celular" optional error={errors.mobile?.message}>
            <Controller
              control={control}
              name="mobile"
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
      </Card>

      <Card>
        <CardHeader title="Endereço" />
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-6">
          <Field label="CEP" optional error={errors.zipCode?.message} className="lg:col-span-2">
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
          <Field
            label="Logradouro"
            optional
            error={errors.street?.message}
            className="lg:col-span-4"
          >
            <Input {...register('street')} />
          </Field>
          <Field label="Número" optional error={errors.number?.message} className="lg:col-span-2">
            <Input {...register('number')} />
          </Field>
          <Field
            label="Complemento"
            optional
            error={errors.complement?.message}
            className="lg:col-span-4"
          >
            <Input {...register('complement')} />
          </Field>
          <Field label="Bairro" optional error={errors.district?.message} className="lg:col-span-2">
            <Input {...register('district')} />
          </Field>
          <Field label="Cidade" optional error={errors.city?.message} className="lg:col-span-3">
            <Input {...register('city')} />
          </Field>
          <Field label="UF" optional error={errors.state?.message}>
            <Select options={[{ value: '', label: '—' }, ...UF_OPTIONS]} {...register('state')} />
          </Field>
        </div>
      </Card>

      <Card>
        <CardHeader
          title="Carteira e observações"
          description={
            isProducer
              ? 'Você fica como produtor responsável por este cliente.'
              : isAgent
                ? 'Escolha um dos seus produtores como responsável.'
                : 'Sem produtor, o cliente fica direto com a corretora.'
          }
        />
        <div className="flex flex-col gap-5">
          {!isProducer && (
            <Field
              label="Produtor responsável"
              optional={!isAgent}
              error={errors.producerId?.message}
            >
              <Controller
                control={control}
                name="producerId"
                render={({ field }) => (
                  <AsyncSelect
                    value={field.value}
                    selected={client?.producer ? partnerOption(client.producer) : null}
                    onChange={(option) => field.onChange(option?.value ?? null)}
                    onBlur={field.onBlur}
                    loadOptions={loadPartners('PRODUCER')}
                    queryKey={['partners', 'select', 'PRODUCER']}
                    placeholder={isAgent ? 'Selecione o produtor' : 'Direto da corretora'}
                    searchPlaceholder="Buscar produtor pelo nome"
                    emptyText="Nenhum produtor ativo encontrado."
                  />
                )}
              />
            </Field>
          )}
          <Field label="Observações" optional error={errors.notes?.message}>
            <Textarea rows={4} {...register('notes')} />
          </Field>
        </div>
      </Card>

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <ButtonLink href={cancelHref} variant="ghost">
          Cancelar
        </ButtonLink>
        <Button
          type="submit"
          variant="dark"
          icon="lucide:check"
          loading={mutation.isPending}
          disabled={editing && !isDirty}
        >
          {editing ? 'Salvar alterações' : 'Cadastrar cliente'}
        </Button>
      </div>
    </form>
  );
}
