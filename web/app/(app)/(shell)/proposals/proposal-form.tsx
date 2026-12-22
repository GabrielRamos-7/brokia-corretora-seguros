'use client';

// Formulário de proposta (PRD, seções 8.7.1 e 12.3), para cadastro e edição de rascunho: cliente,
// seguradora, ramo, produtor, vigência, valores e parcelas, percentuais e itens com coberturas.
// IOF, total e parcelas vêm de POST /proposals/calculate (ProposalTotals); a tela nunca calcula.
// No cadastro os itens vão no corpo do POST; na edição cada item é gravado na hora pelas rotas de
// item e o botão "Salvar alterações" envia só os campos alterados (PATCH).
import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Controller, useForm, useWatch, type Control } from 'react-hook-form';
import {
  proposalCreateBodySchema,
  proposalUpdateBodySchema,
  type ClientResponse,
  type DealResponse,
  type InsurerResponse,
  type PaymentMethod,
  type ProposalCreateBody,
  type ProposalItemCreateBody,
  type ProposalResponse,
  type ProposalUpdateBody,
} from '@brokia/shared';
import { AsyncSelect, type AsyncOption } from '@/components/forms/async-select';
import { DateInput } from '@/components/forms/date-input';
import { MoneyInput } from '@/components/forms/money-input';
import { PercentInput } from '@/components/forms/percent-input';
import {
  insurerOption,
  lineOption,
  loadClients,
  loadInsurers,
  loadLines,
  loadPartners,
  partnerOption,
} from '@/components/domain/option-loaders';
import {
  itemFromResponse,
  itemToBody,
  type ItemView,
} from '@/components/domain/proposals/item-view';
import { ProposalItemDrawer } from '@/components/domain/proposals/proposal-item-drawer';
import { ProposalItemsCard } from '@/components/domain/proposals/proposal-items-card';
import { ProposalTotals, type PricingInput } from '@/components/domain/proposals/proposal-totals';
import { RowAction } from '@/components/data/data-table';
import { Button, ButtonLink } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { toast } from '@/components/ui/toast';
import { useMeData } from '@/hooks/use-me';
import { useResourceDetail, useResourceMutation } from '@/hooks/use-resource';
import { api } from '@/lib/api-client';
import { errorMessage } from '@/lib/api-error';
import { handleFormError, type FieldErrorRule } from '@/lib/form-errors';
import { formResolver } from '@/lib/form-resolver';
import { addYearsDateOnly, formatPercent, formatPersonDocument, todayDateOnly } from '@/lib/format';
import { INSTALLMENTS_COUNT_OPTIONS, PAYMENT_METHOD_OPTIONS } from '@/lib/options';
import { RESOURCES } from '@/lib/query-client';

interface ProposalFormValues {
  clientId: string | null;
  insurerId: string | null;
  lineId: string | null;
  producerId: string | null;
  insurerProposalNumber: string;
  startDate: string;
  endDate: string;
  validUntil: string;
  netPremium: string;
  policyFee: string;
  installmentsCount: string;
  firstDueDate: string;
  paymentMethod: PaymentMethod;
  commissionRatePercent: string;
  agentSharePercent: string;
  producerSharePercent: string;
  notes: string;
}

type FieldName = keyof ProposalFormValues;

const ALL_FIELDS: FieldName[] = [
  'clientId',
  'insurerId',
  'lineId',
  'producerId',
  'insurerProposalNumber',
  'startDate',
  'endDate',
  'validUntil',
  'netPremium',
  'policyFee',
  'installmentsCount',
  'firstDueDate',
  'paymentMethod',
  'commissionRatePercent',
  'agentSharePercent',
  'producerSharePercent',
  'notes',
];

// 409/422 sem `details`: a mensagem da API (já em pt-BR) indica o campo. A primeira regra que
// casar vence, por isso as mais específicas vêm antes.
const ERROR_RULES: FieldErrorRule[] = [
  { status: 422, match: /comissão/i, field: 'commissionRatePercent' },
  { status: 422, match: /repasse do agente|não tem agente/i, field: 'agentSharePercent' },
  {
    status: 422,
    match: /repasse do produtor|soma dos repasses|não tem produtor/i,
    field: 'producerSharePercent',
  },
  { status: 422, match: /produtor/i, field: 'producerId' },
  { status: 422, match: /^seguradora/i, field: 'insurerId' },
  { status: 422, match: /^ramo/i, field: 'lineId' },
  { status: 422, match: /^o cliente/i, field: 'clientId' },
  { status: 422, match: /fim da vigência|vigência não pode/i, field: 'endDate' },
  { status: 422, match: /validade/i, field: 'validUntil' },
];

const blank = (value: string) => (value.trim() === '' ? undefined : value);

/** Negociação de origem (`?dealId=`): cliente, ramo, seguradora e produtor vêm dela. */
export type ProposalDealSource = Pick<
  DealResponse,
  'id' | 'title' | 'client' | 'line' | 'insurer' | 'producer'
>;

function toFormValues(
  proposal: ProposalResponse | undefined,
  client: ClientResponse | null | undefined,
  deal: ProposalDealSource | null | undefined,
): ProposalFormValues {
  const today = todayDateOnly();
  return {
    clientId: proposal?.client.id ?? client?.id ?? null,
    insurerId: proposal?.insurer.id ?? deal?.insurer?.id ?? null,
    lineId: proposal?.line.id ?? deal?.line?.id ?? null,
    producerId: proposal
      ? (proposal.producer?.id ?? null)
      : (deal?.producer?.id ?? client?.producer?.id ?? null),
    insurerProposalNumber: proposal?.insurerProposalNumber ?? '',
    startDate: proposal?.startDate ?? today,
    endDate: proposal?.endDate ?? addYearsDateOnly(today, 1),
    validUntil: proposal?.validUntil ?? '',
    netPremium: proposal?.netPremium ?? '',
    policyFee: proposal?.policyFee ?? '',
    installmentsCount: String(proposal?.installmentsCount ?? 1),
    firstDueDate: proposal?.firstDueDate ?? today,
    paymentMethod: proposal?.paymentMethod ?? 'BANK_SLIP',
    commissionRatePercent: proposal?.commissionRatePercent ?? '',
    agentSharePercent: proposal?.agentSharePercent ?? '',
    producerSharePercent: proposal?.producerSharePercent ?? '',
    notes: proposal?.notes ?? '',
  };
}

/** Valores do formulário → corpo dos contratos (vazios saem ou viram null, conforme o campo). */
function cleanValues(values: ProposalFormValues, isProducer: boolean) {
  return {
    clientId: values.clientId ?? undefined,
    insurerId: values.insurerId ?? undefined,
    lineId: values.lineId ?? undefined,
    ...(isProducer ? {} : { producerId: values.producerId }),
    insurerProposalNumber: values.insurerProposalNumber,
    startDate: blank(values.startDate),
    endDate: blank(values.endDate),
    validUntil: blank(values.validUntil) ?? null,
    netPremium: blank(values.netPremium),
    policyFee: blank(values.policyFee) ?? '0',
    installmentsCount: values.installmentsCount,
    firstDueDate: blank(values.firstDueDate),
    paymentMethod: values.paymentMethod,
    commissionRatePercent: blank(values.commissionRatePercent),
    agentSharePercent: blank(values.agentSharePercent),
    producerSharePercent: blank(values.producerSharePercent),
    notes: values.notes,
  };
}

type FormOutput = ProposalCreateBody | ProposalUpdateBody;

function PricingTotals({ control }: { control: Control<ProposalFormValues, unknown, FormOutput> }) {
  const [lineId, netPremium, policyFee, installmentsCount, firstDueDate] = useWatch({
    control,
    name: ['lineId', 'netPremium', 'policyFee', 'installmentsCount', 'firstDueDate'],
  });
  const input: PricingInput = { lineId, netPremium, policyFee, installmentsCount, firstDueDate };
  return <ProposalTotals input={input} />;
}

export interface ProposalFormProps {
  proposal?: ProposalResponse;
  /** Cliente vindo de `?clientId=` (botão "Nova proposta" da ficha do cliente). */
  initialClient?: ClientResponse | null;
  /** Negociação de origem: a proposta nasce ligada a ela (`dealId`). */
  deal?: ProposalDealSource | null;
}

export function ProposalForm({ proposal, initialClient, deal }: ProposalFormProps) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const me = useMeData();
  const editing = !!proposal;
  const isProducer = me.role === 'producer';
  const isAgent = me.role === 'agent';
  const fields = ALL_FIELDS.filter((f) => !(isProducer && f === 'producerId'));

  const {
    register,
    control,
    handleSubmit,
    setError,
    setValue,
    formState: { errors, isDirty, dirtyFields },
  } = useForm<ProposalFormValues, unknown, ProposalCreateBody | ProposalUpdateBody>({
    resolver: formResolver<ProposalFormValues, ProposalCreateBody | ProposalUpdateBody>(
      editing ? proposalUpdateBodySchema : proposalCreateBodySchema,
      (values) => cleanValues(values, isProducer),
    ),
    defaultValues: toFormValues(proposal, initialClient, deal),
  });
  const [clientId, lineId, insurerId] = useWatch({
    control,
    name: ['clientId', 'lineId', 'insurerId'],
  });

  // Itens: no cadastro ficam aqui até o POST; na edição vêm da API.
  const [localItems, setLocalItems] = useState<ItemView[]>([]);
  const items = editing ? proposal.items.map(itemFromResponse) : localItems;
  const hasItems = items.length > 0;
  const [drawer, setDrawer] = useState<{ item: ItemView | null } | null>(null);
  const [removing, setRemoving] = useState<ItemView | null>(null);
  const [removingPending, setRemovingPending] = useState(false);

  // Produtor sugerido = o responsável pelo cliente escolhido (a API faz o mesmo quando ausente).
  const [producerSelected, setProducerSelected] = useState<AsyncOption | null>(
    proposal?.producer
      ? partnerOption(proposal.producer)
      : deal?.producer
        ? partnerOption(deal.producer)
        : initialClient?.producer
          ? partnerOption(initialClient.producer)
          : null,
  );
  const [seededClient, setSeededClient] = useState<string | null>(
    proposal?.client.id ?? initialClient?.id ?? null,
  );
  const clientDetail = useResourceDetail<ClientResponse>(RESOURCES.clients, clientId);
  if (
    !isProducer &&
    clientDetail.data &&
    clientDetail.data.id === clientId &&
    seededClient !== clientId
  ) {
    setSeededClient(clientId);
    const producer = clientDetail.data.producer;
    setProducerSelected(producer ? partnerOption(producer) : null);
    setValue('producerId', producer?.id ?? null, { shouldDirty: true });
  }

  const insurer = useResourceDetail<InsurerResponse>(RESOURCES.insurers, insurerId);

  const create = useResourceMutation<ProposalResponse, ProposalCreateBody>(
    RESOURCES.proposals,
    (body) => ({ path: '/proposals', method: 'POST', body }),
    {
      alsoInvalidate: deal
        ? [RESOURCES.clients, RESOURCES.deals, RESOURCES.board]
        : [RESOURCES.clients],
      onSuccess: (saved) => {
        toast.success({
          title: 'Rascunho salvo.',
          description: `Proposta ${saved.number} criada.`,
        });
        router.push(`/proposals/${saved.id}`);
      },
      onError: (error) => handleFormError(error, setError, fields, ERROR_RULES),
    },
  );

  const update = useResourceMutation<ProposalResponse, ProposalUpdateBody>(
    RESOURCES.proposals,
    (body) => ({ path: `/proposals/${proposal!.id}`, method: 'PATCH', body }),
    {
      onSuccess: (saved) => {
        toast.success('Proposta atualizada.');
        router.push(`/proposals/${saved.id}`);
      },
      onError: (error) => handleFormError(error, setError, fields, ERROR_RULES),
    },
  );

  const onSubmit = (body: ProposalCreateBody | ProposalUpdateBody) => {
    if (!editing) {
      const createBody = {
        ...(body as ProposalCreateBody),
        ...(deal ? { dealId: deal.id } : {}),
      };
      create.mutate(hasItems ? { ...createBody, items: items.map(itemToBody) } : createBody);
      return;
    }
    // Só o que mudou (os percentuais atuais não são reenviados à toa).
    const dirty = dirtyFields as Partial<Record<FieldName, boolean>>;
    const patch = Object.fromEntries(
      Object.entries(body).filter(([key]) => dirty[key as FieldName]),
    ) as ProposalUpdateBody;
    if (Object.keys(patch).length === 0) return;
    update.mutate(patch);
  };

  const invalidateProposal = () =>
    queryClient.invalidateQueries({ queryKey: [RESOURCES.proposals] });

  const saveItem = async (view: ItemView, body: ProposalItemCreateBody) => {
    if (!editing) {
      setLocalItems((current) =>
        current.some((i) => i.key === view.key)
          ? current.map((i) => (i.key === view.key ? view : i))
          : [...current, view],
      );
      setDrawer(null);
      return;
    }
    if (view.id) {
      await api(`/proposals/${proposal.id}/items/${view.id}`, {
        method: 'PATCH',
        body: { coverages: body.coverages, notes: body.notes },
      });
    } else {
      await api(`/proposals/${proposal.id}/items`, { method: 'POST', body });
    }
    await invalidateProposal();
    toast.success(view.id ? 'Item atualizado.' : 'Item adicionado.');
    setDrawer(null);
  };

  const removeItem = async (view: ItemView) => {
    if (!editing) {
      setLocalItems((current) => current.filter((i) => i.key !== view.key));
      setRemoving(null);
      return;
    }
    setRemovingPending(true);
    try {
      await api(`/proposals/${proposal.id}/items/${view.id}`, { method: 'DELETE' });
      await invalidateProposal();
      toast.success('Item removido.');
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setRemovingPending(false);
      setRemoving(null);
    }
  };

  const canAddItems = !!clientId && !!lineId;
  const pending = create.isPending || update.isPending;
  const cancelHref = editing ? `/proposals/${proposal.id}` : '/proposals';
  const lockHint = hasItems ? 'Remova os itens para trocar.' : undefined;

  const commissionHint = editing
    ? 'Valor atual da proposta.'
    : insurer.data?.defaultCommissionRatePercent
      ? `Vazio usa a comissão padrão da seguradora (${formatPercent(insurer.data.defaultCommissionRatePercent)}).`
      : insurer.data
        ? 'A seguradora não tem comissão padrão: informe o percentual.'
        : 'Vazio usa a comissão padrão da seguradora.';
  const shareHint = editing
    ? 'Valor atual da proposta.'
    : 'Vazio usa o repasse do cadastro (0 sem agente ou produtor).';

  const valuesCard = (
    <Card>
      <CardHeader
        title="Valores e pagamento"
        description="Informe o prêmio líquido da cotação; IOF e total são calculados pelo sistema."
      />
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Prêmio líquido" error={errors.netPremium?.message}>
          <Controller
            control={control}
            name="netPremium"
            render={({ field }) => (
              <MoneyInput
                value={field.value}
                onValueChange={field.onChange}
                onBlur={field.onBlur}
              />
            )}
          />
        </Field>
        <Field label="Custo de apólice" optional error={errors.policyFee?.message}>
          <Controller
            control={control}
            name="policyFee"
            render={({ field }) => (
              <MoneyInput
                value={field.value}
                onValueChange={field.onChange}
                onBlur={field.onBlur}
              />
            )}
          />
        </Field>
        <Field label="Parcelas" error={errors.installmentsCount?.message}>
          <Select options={INSTALLMENTS_COUNT_OPTIONS} {...register('installmentsCount')} />
        </Field>
        <Field label="1º vencimento" error={errors.firstDueDate?.message}>
          <DateInput {...register('firstDueDate')} />
        </Field>
        <Field
          label="Forma de pagamento"
          error={errors.paymentMethod?.message}
          className="sm:col-span-2"
        >
          <Select options={PAYMENT_METHOD_OPTIONS} {...register('paymentMethod')} />
        </Field>
      </div>
    </Card>
  );

  return (
    <>
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="flex flex-col gap-6">
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem] xl:grid-cols-[minmax(0,1fr)_24rem]">
          <div className="flex min-w-0 flex-col gap-6">
            <Card>
              <CardHeader
                title="Cliente e seguradora"
                description={
                  isProducer
                    ? 'Você fica como produtor da proposta.'
                    : 'O produtor sugerido é o responsável pelo cliente.'
                }
              />
              <div className="grid gap-5 sm:grid-cols-2">
                <Field
                  label="Cliente"
                  error={errors.clientId?.message}
                  hint={deal ? `Cliente da negociação "${deal.title}".` : lockHint}
                  className="sm:col-span-2"
                >
                  <Controller
                    control={control}
                    name="clientId"
                    render={({ field }) => (
                      <AsyncSelect
                        value={field.value}
                        selected={
                          proposal
                            ? {
                                value: proposal.client.id,
                                label: proposal.client.name,
                                description: formatPersonDocument(proposal.client.document),
                              }
                            : initialClient
                              ? {
                                  value: initialClient.id,
                                  label: initialClient.name,
                                  description: formatPersonDocument(
                                    initialClient.document,
                                    initialClient.type,
                                  ),
                                }
                              : null
                        }
                        onChange={(option) => field.onChange(option?.value ?? null)}
                        onBlur={field.onBlur}
                        loadOptions={loadClients}
                        queryKey={['clients', 'select']}
                        placeholder="Selecione o cliente"
                        searchPlaceholder="Buscar por nome, CPF/CNPJ ou e-mail"
                        emptyText="Nenhum cliente ativo encontrado."
                        disabled={hasItems || !!deal}
                        clearable={false}
                      />
                    )}
                  />
                </Field>
                <Field label="Seguradora" error={errors.insurerId?.message}>
                  <Controller
                    control={control}
                    name="insurerId"
                    render={({ field }) => (
                      <AsyncSelect
                        value={field.value}
                        selected={
                          proposal
                            ? insurerOption(proposal.insurer)
                            : deal?.insurer
                              ? insurerOption(deal.insurer)
                              : null
                        }
                        onChange={(option) => field.onChange(option?.value ?? null)}
                        onBlur={field.onBlur}
                        loadOptions={loadInsurers}
                        queryKey={['insurers', 'select']}
                        placeholder="Selecione a seguradora"
                        searchPlaceholder="Buscar seguradora"
                        emptyText="Nenhuma seguradora ativa encontrada."
                        clearable={false}
                      />
                    )}
                  />
                </Field>
                <Field label="Ramo" error={errors.lineId?.message} hint={lockHint}>
                  <Controller
                    control={control}
                    name="lineId"
                    render={({ field }) => (
                      <AsyncSelect
                        value={field.value}
                        selected={
                          proposal
                            ? lineOption(proposal.line)
                            : deal?.line
                              ? lineOption({ ...deal.line, code: '' })
                              : null
                        }
                        onChange={(option) => field.onChange(option?.value ?? null)}
                        onBlur={field.onBlur}
                        loadOptions={loadLines}
                        queryKey={['lines', 'select']}
                        placeholder="Selecione o ramo"
                        searchPlaceholder="Buscar ramo"
                        emptyText="Nenhum ramo ativo encontrado."
                        disabled={hasItems}
                        clearable={false}
                      />
                    )}
                  />
                </Field>
                {!isProducer && (
                  <Field
                    label="Produtor"
                    optional={!isAgent}
                    error={errors.producerId?.message}
                    hint={
                      isAgent
                        ? 'Um dos seus produtores.'
                        : 'Sem produtor, a proposta fica com a corretora.'
                    }
                    className="sm:col-span-2"
                  >
                    <Controller
                      control={control}
                      name="producerId"
                      render={({ field }) => (
                        <AsyncSelect
                          value={field.value}
                          selected={producerSelected}
                          onChange={(option) => field.onChange(option?.value ?? null)}
                          onBlur={field.onBlur}
                          loadOptions={loadPartners('PRODUCER')}
                          queryKey={['partners', 'select', 'PRODUCER']}
                          placeholder="Direto da corretora"
                          searchPlaceholder="Buscar produtor pelo nome"
                          emptyText="Nenhum produtor ativo encontrado."
                        />
                      )}
                    />
                  </Field>
                )}
              </div>
            </Card>

            <Card>
              <CardHeader title="Vigência e validade" />
              <div className="grid gap-5 sm:grid-cols-2">
                <Field label="Início da vigência" error={errors.startDate?.message}>
                  <DateInput {...register('startDate')} />
                </Field>
                <Field label="Fim da vigência" error={errors.endDate?.message}>
                  <DateInput {...register('endDate')} />
                </Field>
                <Field
                  label="Válida até"
                  optional
                  hint="Depois desta data a proposta expira sozinha."
                  error={errors.validUntil?.message}
                >
                  <DateInput {...register('validUntil')} />
                </Field>
                <Field
                  label="Nº da proposta na seguradora"
                  optional
                  error={errors.insurerProposalNumber?.message}
                >
                  <Input
                    className="font-mono"
                    autoComplete="off"
                    {...register('insurerProposalNumber')}
                  />
                </Field>
              </div>
            </Card>

            {valuesCard}

            <div className="lg:hidden">
              <PricingTotals control={control} />
            </div>

            <Card>
              <CardHeader
                title="Comissão e repasses"
                description="Percentuais sobre o prêmio líquido; os repasses são partes da comissão."
              />
              <div className="grid gap-5 sm:grid-cols-3">
                <Field
                  label="Comissão da corretora"
                  optional={!editing}
                  hint={commissionHint}
                  error={errors.commissionRatePercent?.message}
                >
                  <Controller
                    control={control}
                    name="commissionRatePercent"
                    render={({ field }) => (
                      <PercentInput
                        value={field.value}
                        onValueChange={field.onChange}
                        onBlur={field.onBlur}
                      />
                    )}
                  />
                </Field>
                <Field
                  label="Repasse do agente"
                  optional={!editing}
                  hint={shareHint}
                  error={errors.agentSharePercent?.message}
                >
                  <Controller
                    control={control}
                    name="agentSharePercent"
                    render={({ field }) => (
                      <PercentInput
                        value={field.value}
                        onValueChange={field.onChange}
                        onBlur={field.onBlur}
                      />
                    )}
                  />
                </Field>
                <Field
                  label="Repasse do produtor"
                  optional={!editing}
                  hint={shareHint}
                  error={errors.producerSharePercent?.message}
                >
                  <Controller
                    control={control}
                    name="producerSharePercent"
                    render={({ field }) => (
                      <PercentInput
                        value={field.value}
                        onValueChange={field.onChange}
                        onBlur={field.onBlur}
                      />
                    )}
                  />
                </Field>
              </div>
            </Card>

            <ProposalItemsCard
              items={items}
              description={
                editing
                  ? 'Cada alteração de item é gravada na hora.'
                  : 'Pelo menos um item é necessário para enviar a proposta.'
              }
              headerActions={
                <Button
                  variant="secondary"
                  size="sm"
                  icon="lucide:plus"
                  disabled={!canAddItems}
                  onClick={() => setDrawer({ item: null })}
                >
                  Adicionar item
                </Button>
              }
              emptyText={canAddItems ? 'Nenhum item ainda' : 'Escolha o cliente e o ramo'}
              emptyAction={
                canAddItems ? (
                  <Button
                    variant="secondary"
                    icon="lucide:plus"
                    onClick={() => setDrawer({ item: null })}
                  >
                    Adicionar o primeiro item
                  </Button>
                ) : undefined
              }
              actions={(item) => (
                <>
                  <RowAction
                    icon="lucide:pencil"
                    label={`Editar ${item.coveredItem.description}`}
                    onClick={() => setDrawer({ item })}
                  />
                  <RowAction
                    icon="lucide:trash-2"
                    label={`Remover ${item.coveredItem.description}`}
                    danger
                    onClick={() => setRemoving(item)}
                  />
                </>
              )}
            />

            <Card>
              <CardHeader title="Observações" />
              <Field label="Observações internas" optional error={errors.notes?.message}>
                <Textarea rows={4} {...register('notes')} />
              </Field>
            </Card>
          </div>

          <div className="hidden lg:sticky lg:top-24 lg:block">
            <PricingTotals control={control} />
          </div>
        </div>

        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <ButtonLink href={cancelHref} variant="ghost">
            Cancelar
          </ButtonLink>
          <Button
            type="submit"
            variant="dark"
            icon="lucide:check"
            loading={pending}
            disabled={editing && !isDirty}
          >
            {editing ? 'Salvar alterações' : 'Salvar rascunho'}
          </Button>
        </div>
      </form>

      {/* Fora do <form> da proposta: o drawer tem o próprio formulário. */}
      {clientId && lineId && (
        <ProposalItemDrawer
          open={!!drawer}
          onClose={() => setDrawer(null)}
          clientId={clientId}
          lineId={lineId}
          takenIds={items.filter((i) => i.key !== drawer?.item?.key).map((i) => i.coveredItem.id)}
          item={drawer?.item}
          onSubmit={saveItem}
        />
      )}

      <ConfirmDialog
        open={!!removing}
        onClose={() => setRemoving(null)}
        onConfirm={() => removing && void removeItem(removing)}
        loading={removingPending}
        tone="danger"
        title="Remover item?"
        description={
          removing && (
            <>
              <span className="font-medium text-forest-950">
                {removing.coveredItem.description}
              </span>{' '}
              sai da proposta com as coberturas escolhidas. O cadastro do item continua no cliente.
            </>
          )
        }
        confirmLabel="Remover"
      />
    </>
  );
}
