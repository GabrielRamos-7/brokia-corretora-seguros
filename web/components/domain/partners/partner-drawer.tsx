'use client';

// Agente ou produtor em painel lateral (PRD, seção 8.5). Agente pode ser PF ou PJ; produtor é
// sempre pessoa física e pode trabalhar para um agente. O repasse é o percentual da comissão da
// corretora; o limite de 100% (agente + produtor) é checado pela API e volta ao campo.
import { useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import {
  PARTNER_KIND_LABELS,
  partnerCreateBodySchema,
  partnerUpdateBodySchema,
  type PartnerCreateBody,
  type PartnerKind,
  type PartnerResponse,
  type PartnerUpdateBody,
  type PersonType,
} from '@brokia/shared';
import { AsyncSelect } from '@/components/forms/async-select';
import { DocumentInput } from '@/components/forms/document-input';
import { PhoneInput } from '@/components/forms/masked-input';
import { PercentInput } from '@/components/forms/percent-input';
import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Segmented } from '@/components/ui/segmented';
import { Textarea } from '@/components/ui/textarea';
import { toast } from '@/components/ui/toast';
import { useResourceMutation } from '@/hooks/use-resource';
import { handleFormError, type FieldErrorRule } from '@/lib/form-errors';
import { formResolver } from '@/lib/form-resolver';
import { RESOURCES } from '@/lib/query-client';
import { loadPartners, partnerOption } from '../option-loaders';

const FORM_ID = 'partner-form';

interface PartnerFormValues {
  type: PersonType;
  name: string;
  document: string;
  email: string;
  phone: string;
  susepCode: string;
  commissionSharePercent: string;
  parentId: string | null;
  pixKey: string;
  notes: string;
}

const FIELDS = [
  'type',
  'name',
  'document',
  'email',
  'phone',
  'susepCode',
  'commissionSharePercent',
  'parentId',
  'pixKey',
  'notes',
];

const ERROR_RULES: FieldErrorRule[] = [
  { status: 409, match: /CPF|CNPJ/, field: 'document' },
  { status: 422, match: /repasse/i, field: 'commissionSharePercent' },
  { status: 422, match: /agente/i, field: 'parentId' },
  { status: 422, match: /pessoa física|documento/i, field: 'document' },
];

/** Vazio vira `null` (documento) ou fica de fora (repasse); produtor não tem tipo PJ. */
function clean(values: PartnerFormValues, kind: PartnerKind, editing: boolean) {
  const { parentId, commissionSharePercent, document, ...rest } = values;
  const body: Record<string, unknown> = {
    ...rest,
    document: document.trim() || null,
    commissionSharePercent: commissionSharePercent.trim() || undefined,
  };
  if (kind === 'PRODUCER') {
    body.parentId = parentId;
    body.type = 'INDIVIDUAL';
  }
  return editing ? body : { kind, ...body };
}

function PartnerForm({
  kind,
  partner,
  onSaved,
  onPendingChange,
}: {
  kind: PartnerKind;
  partner?: PartnerResponse;
  onSaved: (partner: PartnerResponse) => void;
  onPendingChange: (pending: boolean) => void;
}) {
  const editing = !!partner;
  const isAgent = kind === 'AGENT';
  const {
    register,
    control,
    handleSubmit,
    setError,
    setValue,
    formState: { errors },
  } = useForm<PartnerFormValues, unknown, PartnerCreateBody | PartnerUpdateBody>({
    resolver: formResolver<PartnerFormValues, PartnerCreateBody | PartnerUpdateBody>(
      editing ? partnerUpdateBodySchema : partnerCreateBodySchema,
      (values) => clean(values, kind, editing),
    ),
    defaultValues: {
      type: partner?.type ?? 'INDIVIDUAL',
      name: partner?.name ?? '',
      document: partner?.document ?? '',
      email: partner?.email ?? '',
      phone: partner?.phone ?? '',
      susepCode: partner?.susepCode ?? '',
      commissionSharePercent: partner?.commissionSharePercent ?? '',
      parentId: partner?.parent?.id ?? null,
      pixKey: partner?.pixKey ?? '',
      notes: partner?.notes ?? '',
    },
  });
  const type = useWatch({ control, name: 'type' });
  const isCompany = type === 'COMPANY';

  const mutation = useResourceMutation<PartnerResponse, PartnerCreateBody | PartnerUpdateBody>(
    RESOURCES.partners,
    (body) =>
      editing
        ? { path: `/partners/${partner.id}`, method: 'PATCH', body }
        : { path: '/partners', method: 'POST', body },
    {
      onMutate: () => onPendingChange(true),
      onSettled: () => onPendingChange(false),
      onSuccess: (saved) => {
        const noun = PARTNER_KIND_LABELS[kind];
        toast.success(editing ? `${noun} atualizado.` : `${noun} cadastrado.`);
        onSaved(saved);
      },
      onError: (error) => handleFormError(error, setError, FIELDS, ERROR_RULES),
    },
  );

  return (
    <form
      id={FORM_ID}
      onSubmit={handleSubmit((body) => mutation.mutate(body))}
      noValidate
      className="flex flex-col gap-5"
    >
      {isAgent && (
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
      <Field label={isCompany ? 'Razão social' : 'Nome completo'} error={errors.name?.message}>
        <Input autoComplete="off" {...register('name')} />
      </Field>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label={isCompany ? 'CNPJ' : 'CPF'} optional error={errors.document?.message}>
          <Controller
            control={control}
            name="document"
            render={({ field }) => (
              <DocumentInput
                kind={isCompany ? 'cnpj' : 'cpf'}
                value={field.value}
                onValueChange={field.onChange}
                onBlur={field.onBlur}
              />
            )}
          />
        </Field>
        <Field label="Código SUSEP" optional error={errors.susepCode?.message}>
          <Input className="font-mono" {...register('susepCode')} />
        </Field>
      </div>
      {!isAgent && (
        <Field
          label="Agente"
          optional
          hint="Sem agente, o produtor trabalha direto para a corretora."
          error={errors.parentId?.message}
        >
          <Controller
            control={control}
            name="parentId"
            render={({ field }) => (
              <AsyncSelect
                value={field.value}
                selected={partner?.parent ? partnerOption(partner.parent) : null}
                onChange={(option) => field.onChange(option?.value ?? null)}
                onBlur={field.onBlur}
                loadOptions={loadPartners('AGENT')}
                queryKey={['partners', 'select', 'AGENT']}
                placeholder="Direto da corretora"
                searchPlaceholder="Buscar agente pelo nome"
                emptyText="Nenhum agente ativo encontrado."
              />
            )}
          />
        </Field>
      )}
      <Field
        label="Repasse"
        optional
        hint={
          isAgent
            ? 'Percentual da comissão da corretora repassado ao agente. Somado ao de cada produtor dele, não passa de 100%.'
            : 'Percentual da comissão da corretora repassado ao produtor. Com agente, a soma dos dois não passa de 100%.'
        }
        error={errors.commissionSharePercent?.message}
      >
        <Controller
          control={control}
          name="commissionSharePercent"
          render={({ field }) => (
            <PercentInput
              value={field.value}
              onValueChange={field.onChange}
              onBlur={field.onBlur}
            />
          )}
        />
      </Field>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="E-mail" optional error={errors.email?.message}>
          <Input type="email" {...register('email')} />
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
      <Field label="Chave PIX" optional hint="Para os repasses." error={errors.pixKey?.message}>
        <Input autoComplete="off" {...register('pixKey')} />
      </Field>
      <Field label="Observações" optional error={errors.notes?.message}>
        <Textarea rows={3} {...register('notes')} />
      </Field>
    </form>
  );
}

export function PartnerDrawer({
  open,
  onClose,
  kind,
  partner,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  kind: PartnerKind;
  partner?: PartnerResponse;
  onSaved?: (partner: PartnerResponse) => void;
}) {
  const [pending, setPending] = useState(false);
  const noun = PARTNER_KIND_LABELS[kind].toLowerCase();
  const close = () => {
    if (!pending) onClose();
  };
  return (
    <Drawer
      open={open}
      onClose={close}
      title={partner ? `Editar ${noun}` : `Novo ${noun}`}
      className="max-w-xl"
      footer={
        <>
          <Button variant="ghost" onClick={close} disabled={pending}>
            Cancelar
          </Button>
          <Button type="submit" form={FORM_ID} variant="dark" icon="lucide:check" loading={pending}>
            {partner ? 'Salvar alterações' : `Cadastrar ${noun}`}
          </Button>
        </>
      }
    >
      <PartnerForm
        key={partner?.updatedAt ?? 'new'}
        kind={kind}
        partner={partner}
        onPendingChange={setPending}
        onSaved={(saved) => {
          onClose();
          onSaved?.(saved);
        }}
      />
    </Drawer>
  );
}
