'use client';

// Seguradora em painel lateral (PRD, seção 12.3): cadastro, edição (owner, admin, manager) ou
// só leitura para os demais papéis. Nome e CNPJ únicos na corretora são checados pela API (409).
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import {
  insurerCreateBodySchema,
  insurerUpdateBodySchema,
  type InsurerCreateBody,
  type InsurerResponse,
  type InsurerUpdateBody,
} from '@brokia/shared';
import { DocumentInput } from '@/components/forms/document-input';
import { PhoneInput } from '@/components/forms/masked-input';
import { PercentInput } from '@/components/forms/percent-input';
import { RecordActions } from '@/components/domain/record-actions';
import { RecordStatusBadge } from '@/components/domain/record-status';
import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/dialog';
import { DetailList } from '@/components/ui/detail-list';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { toast } from '@/components/ui/toast';
import { usePermissions } from '@/hooks/use-permissions';
import { useResourceDetail, useResourceMutation } from '@/hooks/use-resource';
import { handleFormError, type FieldErrorRule } from '@/lib/form-errors';
import { formResolver } from '@/lib/form-resolver';
import { formatDocument, formatPercent, formatPhone } from '@/lib/format';
import { RESOURCES } from '@/lib/query-client';

const FORM_ID = 'insurer-form';

interface InsurerFormValues {
  name: string;
  legalName: string;
  cnpj: string;
  susepCode: string;
  email: string;
  phone: string;
  website: string;
  defaultCommissionRatePercent: string;
  notes: string;
}

const FIELDS = Object.keys({
  name: 1,
  legalName: 1,
  cnpj: 1,
  susepCode: 1,
  email: 1,
  phone: 1,
  website: 1,
  defaultCommissionRatePercent: 1,
  notes: 1,
} satisfies Record<keyof InsurerFormValues, 1>);

const ERROR_RULES: FieldErrorRule[] = [
  { status: 409, match: /cnpj/i, field: 'cnpj' },
  { status: 409, field: 'name' },
];

function toValues(insurer: InsurerResponse | undefined): InsurerFormValues {
  return {
    name: insurer?.name ?? '',
    legalName: insurer?.legalName ?? '',
    cnpj: insurer?.cnpj ?? '',
    susepCode: insurer?.susepCode ?? '',
    email: insurer?.email ?? '',
    phone: insurer?.phone ?? '',
    website: insurer?.website ?? '',
    defaultCommissionRatePercent: insurer?.defaultCommissionRatePercent ?? '',
    notes: insurer?.notes ?? '',
  };
}

/** CNPJ e comissão vazios viram `null` (limpam o campo). */
function clean(values: InsurerFormValues) {
  return {
    ...values,
    cnpj: values.cnpj.trim() || null,
    defaultCommissionRatePercent: values.defaultCommissionRatePercent.trim() || null,
  };
}

function InsurerForm({
  insurer,
  onSaved,
  onPendingChange,
}: {
  insurer?: InsurerResponse;
  onSaved: () => void;
  onPendingChange: (pending: boolean) => void;
}) {
  const editing = !!insurer;
  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<InsurerFormValues, unknown, InsurerCreateBody | InsurerUpdateBody>({
    resolver: formResolver<InsurerFormValues, InsurerCreateBody | InsurerUpdateBody>(
      editing ? insurerUpdateBodySchema : insurerCreateBodySchema,
      clean,
    ),
    defaultValues: toValues(insurer),
  });

  const mutation = useResourceMutation<InsurerResponse, InsurerCreateBody | InsurerUpdateBody>(
    RESOURCES.insurers,
    (body) =>
      editing
        ? { path: `/insurers/${insurer.id}`, method: 'PATCH', body }
        : { path: '/insurers', method: 'POST', body },
    {
      onMutate: () => onPendingChange(true),
      onSettled: () => onPendingChange(false),
      onSuccess: () => {
        toast.success(editing ? 'Seguradora atualizada.' : 'Seguradora cadastrada.');
        onSaved();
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
      <Field label="Nome" hint="Como a seguradora aparece nas telas." error={errors.name?.message}>
        <Input autoComplete="off" {...register('name')} />
      </Field>
      <Field label="Razão social" optional error={errors.legalName?.message}>
        <Input {...register('legalName')} />
      </Field>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="CNPJ" optional error={errors.cnpj?.message}>
          <Controller
            control={control}
            name="cnpj"
            render={({ field }) => (
              <DocumentInput
                kind="cnpj"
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
      <Field
        label="Comissão padrão"
        optional
        hint="Sugestão para novas propostas, de 0,01% a 100%."
        error={errors.defaultCommissionRatePercent?.message}
      >
        <Controller
          control={control}
          name="defaultCommissionRatePercent"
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
      <Field label="Site" optional error={errors.website?.message}>
        <Input type="url" placeholder="https://" {...register('website')} />
      </Field>
      <Field label="Observações" optional error={errors.notes?.message}>
        <Textarea rows={3} {...register('notes')} />
      </Field>
    </form>
  );
}

function InsurerView({ insurer }: { insurer: InsurerResponse }) {
  return (
    <DetailList
      items={[
        { label: 'Nome', value: insurer.name },
        { label: 'Status', value: <RecordStatusBadge status={insurer.status} /> },
        { label: 'Razão social', value: insurer.legalName, wide: true },
        { label: 'CNPJ', value: insurer.cnpj && formatDocument(insurer.cnpj), mono: true },
        { label: 'Código SUSEP', value: insurer.susepCode, mono: true },
        {
          label: 'Comissão padrão',
          value: formatPercent(insurer.defaultCommissionRatePercent),
          mono: true,
        },
        { label: 'Telefone', value: formatPhone(insurer.phone), mono: true },
        { label: 'E-mail', value: insurer.email },
        { label: 'Site', value: insurer.website },
        { label: 'Observações', value: insurer.notes, wide: true },
      ]}
    />
  );
}

export function InsurerDrawer({
  open,
  onClose,
  selected,
}: {
  open: boolean;
  onClose: () => void;
  /** Linha escolhida na lista; sem ela, cadastro. */
  selected?: InsurerResponse;
}) {
  const { can } = usePermissions();
  const [pending, setPending] = useState(false);
  const detail = useResourceDetail<InsurerResponse>(RESOURCES.insurers, selected?.id, {
    placeholder: selected,
  });
  const insurer = selected ? (detail.data ?? selected) : undefined;
  const canEdit = insurer ? can('insurer', 'update') : can('insurer', 'create');
  const title = !insurer ? 'Nova seguradora' : canEdit ? 'Editar seguradora' : insurer.name;
  const close = () => {
    if (!pending) onClose();
  };

  return (
    <Drawer
      open={open}
      onClose={close}
      title={title}
      className="max-w-xl"
      footer={
        canEdit ? (
          <>
            <Button variant="ghost" onClick={close} disabled={pending}>
              Cancelar
            </Button>
            <Button
              type="submit"
              form={FORM_ID}
              variant="dark"
              icon="lucide:check"
              loading={pending}
            >
              {insurer ? 'Salvar alterações' : 'Cadastrar seguradora'}
            </Button>
          </>
        ) : (
          <Button variant="ghost" onClick={onClose}>
            Fechar
          </Button>
        )
      }
    >
      {insurer && (
        <div className="mb-6 flex flex-wrap items-center gap-2 border-b border-forest-900/5 pb-5">
          <RecordStatusBadge status={insurer.status} />
          <div className="ml-auto flex flex-wrap gap-1">
            <RecordActions
              resource={RESOURCES.insurers}
              path={`/insurers/${insurer.id}`}
              status={insurer.status}
              noun={{ article: 'a', name: 'seguradora' }}
              canToggle={can('insurer', 'update')}
              canDelete={can('insurer', 'delete')}
              inactivateHint="Seguradoras inativas não aparecem para novas propostas, mas continuam nos registros antigos."
              onDeleted={onClose}
              size="sm"
            />
          </div>
        </div>
      )}
      {canEdit ? (
        <InsurerForm
          key={insurer?.updatedAt ?? 'new'}
          insurer={insurer}
          onSaved={onClose}
          onPendingChange={setPending}
        />
      ) : (
        insurer && <InsurerView insurer={insurer} />
      )}
    </Drawer>
  );
}
