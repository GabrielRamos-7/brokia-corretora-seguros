'use client';

// Cadastro e edição de negociação em painel lateral (PRD, seção 8.13): título, cliente da carteira
// ou lead (quem ainda não é cliente), ramo, seguradora, prêmio previsto, previsão de fechamento,
// etapa inicial (só no cadastro), produtor e responsável. A etapa muda só pelo mover; regras de
// escopo e de parceiros ficam na API (o produtor fica com a própria carteira).
import { useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import {
  dealCreateBodySchema,
  dealUpdateBodySchema,
  type DealCreateBody,
  type DealResponse,
  type DealUpdateBody,
  type StageResponse,
} from '@brokia/shared';
import { AsyncSelect } from '@/components/forms/async-select';
import { DateInput } from '@/components/forms/date-input';
import { PhoneInput } from '@/components/forms/masked-input';
import { MoneyInput } from '@/components/forms/money-input';
import {
  insurerOption,
  lineOption,
  loadAssignees,
  loadClients,
  loadInsurers,
  loadLines,
  loadPartners,
  partnerOption,
} from '@/components/domain/option-loaders';
import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Segmented } from '@/components/ui/segmented';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { toast } from '@/components/ui/toast';
import { useMeData } from '@/hooks/use-me';
import { useResourceMutation } from '@/hooks/use-resource';
import { handleFormError, type FieldErrorRule } from '@/lib/form-errors';
import { formResolver } from '@/lib/form-resolver';
import { CRM_RESOURCES, RESOURCES } from '@/lib/query-client';

const FORM_ID = 'deal-form';

type Party = 'client' | 'lead';

interface DealFormValues {
  title: string;
  party: Party;
  clientId: string | null;
  leadName: string;
  leadEmail: string;
  leadPhone: string;
  lineId: string | null;
  insurerId: string | null;
  expectedPremium: string;
  expectedCloseDate: string;
  stageId: string;
  producerId: string | null;
  ownerUserId: string | null;
  notes: string;
}

const FIELDS = [
  'title',
  'clientId',
  'leadName',
  'leadEmail',
  'leadPhone',
  'lineId',
  'insurerId',
  'expectedPremium',
  'expectedCloseDate',
  'stageId',
  'producerId',
  'ownerUserId',
  'notes',
] as const;

// 409/422 sem `details`: a mensagem (já traduzida) aponta o campo.
const ERROR_RULES: FieldErrorRule[] = [
  { status: 409, match: /cliente/i, field: 'clientId' },
  { status: 422, match: /responsável/i, field: 'ownerUserId' },
  { status: 422, match: /produtor/i, field: 'producerId' },
  { status: 422, match: /ramo/i, field: 'lineId' },
  { status: 422, match: /seguradora/i, field: 'insurerId' },
  { status: 422, match: /cliente|lead/i, field: 'clientId' },
  { status: 422, match: /etapa/i, field: 'stageId' },
];

function toValues(deal: DealResponse | undefined, defaultStageId: string): DealFormValues {
  return {
    title: deal?.title ?? '',
    party: deal && !deal.client ? 'lead' : 'client',
    clientId: deal?.client?.id ?? null,
    leadName: deal?.leadName ?? '',
    leadEmail: deal?.leadEmail ?? '',
    leadPhone: deal?.leadPhone ?? '',
    lineId: deal?.line?.id ?? null,
    insurerId: deal?.insurer?.id ?? null,
    expectedPremium: deal?.expectedPremium ?? '',
    expectedCloseDate: deal?.expectedCloseDate ?? '',
    stageId: defaultStageId,
    producerId: deal?.producer?.id ?? null,
    ownerUserId: deal?.owner?.id ?? null,
    notes: deal?.notes ?? '',
  };
}

/** Valores → corpo: o lado não escolhido (cliente ou lead) é limpo; vazios viram `null`. */
function clean(values: DealFormValues, opts: { editing: boolean; sendProducer: boolean }) {
  const isLead = values.party === 'lead';
  return {
    title: values.title,
    clientId: isLead ? null : values.clientId,
    leadName: isLead ? values.leadName : null,
    leadEmail: isLead ? values.leadEmail : null,
    leadPhone: isLead ? values.leadPhone : null,
    lineId: values.lineId,
    insurerId: values.insurerId,
    expectedPremium: values.expectedPremium.trim() || null,
    expectedCloseDate: values.expectedCloseDate,
    ...(opts.sendProducer ? { producerId: values.producerId } : {}),
    ...(values.ownerUserId ? { ownerUserId: values.ownerUserId } : {}),
    notes: values.notes,
    ...(!opts.editing && values.stageId ? { stageId: values.stageId } : {}),
  };
}

function DealForm({
  deal,
  stages,
  defaultStageId,
  onSaved,
  onPendingChange,
}: {
  deal?: DealResponse;
  stages: StageResponse[];
  defaultStageId: string;
  onSaved: (id: string) => void;
  onPendingChange: (pending: boolean) => void;
}) {
  const me = useMeData();
  const editing = !!deal;
  const isProducer = me.role === 'producer';
  const isPortfolio = isProducer || me.role === 'agent';
  // Com proposta, o cliente não muda (a proposta é dele).
  const clientLocked = !!deal?.proposal;

  const {
    register,
    control,
    handleSubmit,
    setError,
    setValue,
    formState: { errors },
  } = useForm<DealFormValues, unknown, DealCreateBody | DealUpdateBody>({
    resolver: formResolver<DealFormValues, DealCreateBody | DealUpdateBody>(
      editing ? dealUpdateBodySchema : dealCreateBodySchema,
      (values) => clean(values, { editing, sendProducer: !isProducer }),
    ),
    defaultValues: toValues(deal, defaultStageId),
  });
  const party = useWatch({ control, name: 'party' });

  const mutation = useResourceMutation<DealResponse, DealCreateBody | DealUpdateBody>(
    RESOURCES.deals,
    (body) =>
      editing
        ? { path: `/crm/deals/${deal.id}`, method: 'PATCH', body }
        : { path: '/crm/deals', method: 'POST', body },
    {
      alsoInvalidate: CRM_RESOURCES.filter((name) => name !== RESOURCES.deals),
      onMutate: () => onPendingChange(true),
      onSettled: () => onPendingChange(false),
      onSuccess: (saved) => {
        toast.success(editing ? 'Negociação atualizada.' : 'Negociação criada.');
        onSaved(saved.id);
      },
      onError: (error) => handleFormError(error, setError, FIELDS, ERROR_RULES),
    },
  );

  const stageOptions = stages.map((stage) => ({ value: stage.id, label: stage.name }));

  return (
    <form
      id={FORM_ID}
      onSubmit={handleSubmit((body) => mutation.mutate(body))}
      noValidate
      className="flex flex-col gap-5"
    >
      <Field
        label="Título"
        hint="O que está sendo negociado. Ex.: Auto da frota 2027."
        error={errors.title?.message}
      >
        <Input autoComplete="off" maxLength={160} {...register('title')} />
      </Field>

      {!clientLocked && (
        <Segmented<Party>
          label="Com quem é a negociação"
          value={party}
          onChange={(value) => setValue('party', value, { shouldDirty: true })}
          options={[
            { value: 'client', label: 'Cliente' },
            { value: 'lead', label: 'Lead (sem cadastro)' },
          ]}
          className="self-start"
        />
      )}

      {party === 'client' ? (
        <Field
          label="Cliente"
          hint={clientLocked ? 'A negociação tem proposta: o cliente não muda.' : undefined}
          error={errors.clientId?.message}
        >
          <Controller
            control={control}
            name="clientId"
            render={({ field }) => (
              <AsyncSelect
                value={field.value}
                selected={deal?.client ? { value: deal.client.id, label: deal.client.name } : null}
                onChange={(option) => field.onChange(option?.value ?? null)}
                onBlur={field.onBlur}
                loadOptions={loadClients}
                queryKey={['clients', 'select']}
                placeholder="Selecione o cliente"
                searchPlaceholder="Buscar por nome, CPF/CNPJ ou e-mail"
                emptyText="Nenhum cliente ativo encontrado."
                disabled={clientLocked}
                clearable={false}
              />
            )}
          />
        </Field>
      ) : (
        <div className="grid gap-5 rounded-tile border border-forest-900/5 bg-forest-50 p-4 sm:grid-cols-2">
          <Field
            label="Nome do lead"
            error={errors.leadName?.message ?? errors.clientId?.message}
            className="sm:col-span-2"
          >
            <Input autoComplete="off" maxLength={120} {...register('leadName')} />
          </Field>
          <Field label="E-mail" optional error={errors.leadEmail?.message}>
            <Input type="email" {...register('leadEmail')} />
          </Field>
          <Field label="Telefone" optional error={errors.leadPhone?.message}>
            <Controller
              control={control}
              name="leadPhone"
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
      )}

      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Ramo" optional error={errors.lineId?.message}>
          <Controller
            control={control}
            name="lineId"
            render={({ field }) => (
              <AsyncSelect
                value={field.value}
                selected={deal?.line ? lineOption({ ...deal.line, code: '' }) : null}
                onChange={(option) => field.onChange(option?.value ?? null)}
                onBlur={field.onBlur}
                loadOptions={loadLines}
                queryKey={['lines', 'select']}
                placeholder="Selecione o ramo"
                searchPlaceholder="Buscar ramo"
                emptyText="Nenhum ramo ativo encontrado."
              />
            )}
          />
        </Field>
        <Field label="Seguradora" optional error={errors.insurerId?.message}>
          <Controller
            control={control}
            name="insurerId"
            render={({ field }) => (
              <AsyncSelect
                value={field.value}
                selected={deal?.insurer ? insurerOption(deal.insurer) : null}
                onChange={(option) => field.onChange(option?.value ?? null)}
                onBlur={field.onBlur}
                loadOptions={loadInsurers}
                queryKey={['insurers', 'select']}
                placeholder="Selecione a seguradora"
                searchPlaceholder="Buscar seguradora"
                emptyText="Nenhuma seguradora ativa encontrada."
              />
            )}
          />
        </Field>
        <Field label="Prêmio previsto" optional error={errors.expectedPremium?.message}>
          <Controller
            control={control}
            name="expectedPremium"
            render={({ field }) => (
              <MoneyInput
                value={field.value}
                onValueChange={field.onChange}
                onBlur={field.onBlur}
              />
            )}
          />
        </Field>
        <Field label="Previsão de fechamento" optional error={errors.expectedCloseDate?.message}>
          <DateInput {...register('expectedCloseDate')} />
        </Field>
      </div>

      {!editing && (
        <Field
          label="Etapa"
          hint="Vazio usa a primeira etapa do funil."
          error={errors.stageId?.message}
        >
          <Select
            options={[{ value: '', label: 'Primeira etapa' }, ...stageOptions]}
            {...register('stageId')}
          />
        </Field>
      )}

      {!isProducer && (
        <Field
          label="Produtor"
          optional={!me.agentId}
          hint={
            me.agentId
              ? 'Um dos seus produtores.'
              : 'Vazio usa o produtor do cliente, quando houver.'
          }
          error={errors.producerId?.message}
        >
          <Controller
            control={control}
            name="producerId"
            render={({ field }) => (
              <AsyncSelect
                value={field.value}
                selected={deal?.producer ? partnerOption(deal.producer) : null}
                onChange={(option) => field.onChange(option?.value ?? null)}
                onBlur={field.onBlur}
                loadOptions={loadPartners('PRODUCER')}
                queryKey={['partners', 'select', 'PRODUCER']}
                placeholder="Sem produtor"
                searchPlaceholder="Buscar produtor pelo nome"
                emptyText="Nenhum produtor ativo encontrado."
              />
            )}
          />
        </Field>
      )}

      {!isPortfolio && (
        <Field
          label="Responsável"
          optional
          hint="Quem cuida da negociação. Vazio: você."
          error={errors.ownerUserId?.message}
        >
          <Controller
            control={control}
            name="ownerUserId"
            render={({ field }) => (
              <AsyncSelect
                aria-label="Responsável"
                value={field.value}
                selected={deal?.owner ? { value: deal.owner.id, label: deal.owner.name } : null}
                onChange={(option) => field.onChange(option?.value ?? null)}
                onBlur={field.onBlur}
                loadOptions={loadAssignees}
                queryKey={['members', 'select', 'all']}
                placeholder="Você"
                searchPlaceholder="Buscar membro"
                emptyText="Nenhum membro encontrado."
              />
            )}
          />
        </Field>
      )}

      <Field label="Observações" optional error={errors.notes?.message}>
        <Textarea rows={3} {...register('notes')} />
      </Field>
    </form>
  );
}

export function DealDrawer({
  open,
  onClose,
  deal,
  stages,
  defaultStageId = '',
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  /** Sem negociação: cadastro. */
  deal?: DealResponse;
  stages: StageResponse[];
  defaultStageId?: string;
  onSaved?: (id: string) => void;
}) {
  const [pending, setPending] = useState(false);
  const close = () => {
    if (!pending) onClose();
  };
  return (
    <Drawer
      open={open}
      onClose={close}
      title={deal ? 'Editar negociação' : 'Nova negociação'}
      className="max-w-xl"
      footer={
        <>
          <Button variant="ghost" onClick={close} disabled={pending}>
            Cancelar
          </Button>
          <Button type="submit" form={FORM_ID} variant="dark" icon="lucide:check" loading={pending}>
            {deal ? 'Salvar alterações' : 'Criar negociação'}
          </Button>
        </>
      }
    >
      <DealForm
        key={deal?.updatedAt ?? `new-${defaultStageId}`}
        deal={deal}
        stages={stages}
        defaultStageId={defaultStageId}
        onSaved={(id) => {
          onClose();
          onSaved?.(id);
        }}
        onPendingChange={setPending}
      />
    </Drawer>
  );
}
