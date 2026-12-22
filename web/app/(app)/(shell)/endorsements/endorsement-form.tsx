'use client';

// Formulário de endosso (PRD, seção 8.9), para o cadastro e a edição do rascunho. O bloco
// "O que muda" depende do tipo: campos cadastrais, inclusão de item com coberturas, exclusão de
// item, troca de coberturas de um item ou só ajuste de prêmio. O efeito financeiro (cobrança,
// restituição ou nenhum) vira o `premiumDelta` com sinal; IOF e total do endosso são calculados
// pela API ao gravar. O formato é conferido com os schemas de @brokia/shared antes do envio; as
// regras (vigência, teto da restituição, item ativo...) são da API e voltam no campo certo.
import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useId, useState } from 'react';
import {
  ENDORSEMENT_TYPE_LABELS,
  ENDORSEMENT_TYPES,
  endorsementCreateBodySchema,
  type CadastralChanges,
  type CoverageChangeChanges,
  type CoveredItemResponse,
  type EndorsementResponse,
  type EndorsementType,
  type EndorsementUpdateBody,
  type ItemInclusionChanges,
  type ItemExclusionChanges,
  type LineDetailResponse,
  type PolicyResponse,
} from '@brokia/shared';
import { AsyncSelect } from '@/components/forms/async-select';
import { DateInput } from '@/components/forms/date-input';
import { MoneyInput } from '@/components/forms/money-input';
import {
  CoveragePicker,
  EMPTY_COVERAGE,
  type CoverageDraft,
  type CoverageOption,
} from '@/components/domain/coverage-picker';
import { loadCoveredItems } from '@/components/domain/option-loaders';
import { PolicyItemChoice } from '@/components/domain/post-sale/policy-item-choice';
import { PolicyPanel } from '@/components/domain/post-sale/policy-panel';
import { RowAction } from '@/components/data/data-table';
import { Badge } from '@/components/ui/badge';
import { Button, ButtonLink } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { Field } from '@/components/ui/field';
import { Icon } from '@/components/ui/icon';
import type { IconName } from '@/components/ui/icons';
import { Input } from '@/components/ui/input';
import { Segmented } from '@/components/ui/segmented';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { toast } from '@/components/ui/toast';
import { useResourceDetail } from '@/hooks/use-resource';
import { api } from '@/lib/api-client';
import { ApiError, errorMessage } from '@/lib/api-error';
import { translateKnownMessage } from '@/lib/api-messages';
import { cn } from '@/lib/cn';
import { formatTerm, todayDateOnly } from '@/lib/format';
import { INSTALLMENTS_COUNT_OPTIONS } from '@/lib/options';
import { RESOURCES } from '@/lib/query-client';

type Effect = 'none' | 'charge' | 'refund';
type Errors = Record<string, string | undefined>;

interface CadastralRow {
  key: number;
  field: string;
  from: string;
  to: string;
}

export const ENDORSEMENT_TYPE_META: Record<EndorsementType, { icon: IconName; hint: string }> = {
  CADASTRAL: { icon: 'lucide:user-cog', hint: 'Correção de dados, sem efeito no prêmio.' },
  ITEM_INCLUSION: { icon: 'lucide:list-plus', hint: 'Inclui um item do cliente na apólice.' },
  ITEM_EXCLUSION: { icon: 'lucide:list-minus', hint: 'Retira um item ativo da apólice.' },
  COVERAGE_CHANGE: {
    icon: 'lucide:sliders-horizontal',
    hint: 'Inclui, altera ou remove coberturas de um item.',
  },
  PREMIUM_ADJUSTMENT: { icon: 'lucide:banknote', hint: 'Cobrança ou restituição de prêmio.' },
};

const EFFECT_HINTS: Record<Effect, string> = {
  none: 'Sem cobrança nem restituição: o prêmio da apólice não muda.',
  charge: 'Cobrança adicional ao cliente, em parcelas que continuam a numeração da apólice.',
  refund: 'Restituição ao cliente, limitada ao prêmio líquido já pago da apólice.',
};

// 409/422 sem `details`: a mensagem (já em pt-BR) indica o campo. A primeira regra vence.
const ERROR_RULES: Array<{ match: RegExp; field: string }> = [
  { match: /data de efeito/i, field: 'effectiveDate' },
  { match: /cobrança adicional/i, field: 'installmentsCount' },
  { match: /restituição|cadastral não altera|ajuste de prêmio/i, field: 'premiumDelta' },
  { match: /item coberto|já está ativo/i, field: 'coveredItemId' },
  { match: /item informado|não está ativo|ao menos um item/i, field: 'policyItemId' },
  { match: /cobertura/i, field: 'coverages' },
];

const sameMoney = (a: string | null | undefined, b: string | null | undefined) =>
  (a ? Number(a) : null) === (b ? Number(b) : null);

const draftOf = (c: {
  insuredAmount: string;
  deductibleAmount?: string | null;
  premiumAmount?: string | null;
}): CoverageDraft => ({
  insuredAmount: c.insuredAmount,
  deductibleAmount: c.deductibleAmount ?? '',
  premiumAmount: c.premiumAmount ?? '',
});

/** Valor inicial do efeito a partir do `premiumDelta` gravado. */
function effectOf(delta: string | undefined, type: EndorsementType): Effect {
  const n = Number(delta ?? 0);
  if (n > 0) return 'charge';
  if (n < 0) return 'refund';
  return type === 'PREMIUM_ADJUSTMENT' ? 'charge' : 'none';
}

export interface EndorsementFormProps {
  policy: PolicyResponse;
  /** Rascunho em edição (tipo e apólice ficam fixos). */
  endorsement?: EndorsementResponse;
}

export function EndorsementForm({ policy, endorsement }: EndorsementFormProps) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const formId = useId();
  const editing = !!endorsement;
  const changes = endorsement?.changes;
  const today = todayDateOnly();

  const [type, setType] = useState<EndorsementType>(endorsement?.type ?? 'CADASTRAL');
  const [description, setDescription] = useState(endorsement?.description ?? '');
  const [effectiveDate, setEffectiveDate] = useState(
    endorsement?.effectiveDate ??
      (today < policy.startDate
        ? policy.startDate
        : today > policy.endDate
          ? policy.endDate
          : today),
  );
  const [effect, setEffect] = useState<Effect>(() =>
    effectOf(endorsement?.premiumDelta, endorsement?.type ?? 'CADASTRAL'),
  );
  const [amount, setAmount] = useState(
    endorsement && Number(endorsement.premiumDelta) !== 0
      ? endorsement.premiumDelta.replace('-', '')
      : '',
  );
  const [installmentsCount, setInstallmentsCount] = useState(
    String(endorsement?.installmentsCount ?? 1),
  );
  const [firstDueDate, setFirstDueDate] = useState(endorsement?.firstDueDate ?? today);

  // CADASTRAL
  const [rowSeq, setRowSeq] = useState(1);
  const [rows, setRows] = useState<CadastralRow[]>(() => {
    const fields =
      endorsement?.type === 'CADASTRAL' ? (changes as CadastralChanges).fields : undefined;
    return fields?.length
      ? fields.map((f, i) => ({ key: -(i + 1), field: f.field, from: f.from ?? '', to: f.to }))
      : [{ key: 0, field: '', from: '', to: '' }];
  });

  // ITEM_INCLUSION
  const inclusion =
    endorsement?.type === 'ITEM_INCLUSION' ? (changes as ItemInclusionChanges) : undefined;
  const [coveredItemId, setCoveredItemId] = useState<string | null>(
    inclusion?.coveredItemId ?? null,
  );
  const [inclusionSelection, setInclusionSelection] = useState<Record<string, CoverageDraft>>(() =>
    Object.fromEntries((inclusion?.coverages ?? []).map((c) => [c.coverageId, draftOf(c)])),
  );
  const [inclusionSeeded, setInclusionSeeded] = useState(!!inclusion);

  // ITEM_EXCLUSION e COVERAGE_CHANGE
  const exclusion =
    endorsement?.type === 'ITEM_EXCLUSION' ? (changes as ItemExclusionChanges) : undefined;
  const coverageChange =
    endorsement?.type === 'COVERAGE_CHANGE' ? (changes as CoverageChangeChanges) : undefined;
  const [policyItemId, setPolicyItemId] = useState<string | null>(
    exclusion?.policyItemId ?? coverageChange?.policyItemId ?? null,
  );
  const activeItems = policy.items.filter((item) => item.status === 'ACTIVE');
  const chosenItem = activeItems.find((item) => item.id === policyItemId) ?? null;
  const currentById = new Map((chosenItem?.coverages ?? []).map((c) => [c.coverageId, c]));
  const [changeSelection, setChangeSelection] = useState<Record<string, CoverageDraft>>(() => {
    if (!coverageChange) return {};
    const item = policy.items.find((i) => i.id === coverageChange.policyItemId);
    const base = Object.fromEntries(
      (item?.coverages ?? [])
        .filter((c) => !coverageChange.remove.includes(c.coverageId))
        .map((c) => [c.coverageId, draftOf(c)]),
    );
    for (const upsert of coverageChange.upsert) base[upsert.coverageId] = draftOf(upsert);
    return base;
  });

  const [errors, setErrors] = useState<Errors>({});
  const [pending, setPending] = useState(false);

  const line = useResourceDetail<LineDetailResponse>(RESOURCES.lines, policy.line.id, {
    enabled: type === 'ITEM_INCLUSION' || type === 'COVERAGE_CHANGE',
  });
  const editingCovered = useResourceDetail<CoveredItemResponse>(
    RESOURCES.coveredItems,
    inclusion?.coveredItemId,
  );

  // A básica do ramo já entra marcada na inclusão de um item novo (a API exige quando existe).
  if (type === 'ITEM_INCLUSION' && !inclusionSeeded && line.data) {
    setInclusionSeeded(true);
    const basic = line.data.coverages.find((c) => c.isBasic && c.status === 'ACTIVE');
    if (basic) setInclusionSelection({ [basic.id]: { ...EMPTY_COVERAGE } });
  }

  const clearError = (...keys: string[]) =>
    setErrors((current) => {
      const next = { ...current };
      for (const key of keys) delete next[key];
      return next;
    });

  const lineCatalog = (extra: CoverageOption[]): CoverageOption[] => {
    const active = (line.data?.coverages ?? [])
      .filter((c) => c.status === 'ACTIVE')
      .map((c) => ({ coverageId: c.id, code: c.code, name: c.name, isBasic: c.isBasic }));
    const missing = extra
      .filter((c) => !active.some((a) => a.coverageId === c.coverageId))
      .map((c) => ({ ...c, inactive: true }));
    return [...active, ...missing];
  };

  const inclusionCatalog = lineCatalog([]);
  const changeCatalog = lineCatalog(
    (chosenItem?.coverages ?? []).map((c) => ({
      coverageId: c.coverageId,
      code: c.code,
      name: c.name,
      isBasic: c.isBasic,
    })),
  );

  const effectOptions: Array<{ value: Effect; label: string }> =
    type === 'CADASTRAL'
      ? [{ value: 'none', label: 'Sem efeito' }]
      : [
          ...(type === 'PREMIUM_ADJUSTMENT'
            ? []
            : [{ value: 'none' as const, label: 'Sem efeito' }]),
          { value: 'charge', label: 'Cobrança' },
          { value: 'refund', label: 'Restituição' },
        ];
  const currentEffect: Effect = effectOptions.some((o) => o.value === effect)
    ? effect
    : (effectOptions[0]?.value ?? 'none');

  const chooseType = (next: EndorsementType) => {
    if (editing) return;
    setType(next);
    if (next === 'CADASTRAL') setEffect('none');
    if (next === 'PREMIUM_ADJUSTMENT' && effect === 'none') setEffect('charge');
    setErrors({});
  };

  const chooseItem = (id: string) => {
    setPolicyItemId(id);
    clearError('policyItemId', 'coverages');
    if (type === 'COVERAGE_CHANGE') {
      const item = activeItems.find((i) => i.id === id);
      setChangeSelection(
        Object.fromEntries((item?.coverages ?? []).map((c) => [c.coverageId, draftOf(c)])),
      );
    }
  };

  const toggleIn =
    (set: typeof setInclusionSelection, seedFrom?: Map<string, CoverageDraft>) =>
    (coverageId: string, checked: boolean) => {
      set((current) => {
        const next = { ...current };
        if (checked) next[coverageId] = seedFrom?.get(coverageId) ?? { ...EMPTY_COVERAGE };
        else delete next[coverageId];
        return next;
      });
      clearError('coverages');
    };

  const amountIn =
    (set: typeof setInclusionSelection) =>
    (coverageId: string, field: keyof CoverageDraft, value: string) => {
      set((current) => ({
        ...current,
        [coverageId]: { ...current[coverageId]!, [field]: value },
      }));
      clearError(`${coverageId}.${field}`);
    };

  const currentDrafts = new Map(
    [...currentById.entries()].map(([id, c]) => [id, draftOf(c)] as const),
  );

  // ---------- Corpo ----------

  const inclusionIds = inclusionCatalog
    .map((c) => c.coverageId)
    .filter((id) => id in inclusionSelection);
  const changeIds = changeCatalog.map((c) => c.coverageId).filter((id) => id in changeSelection);
  const upsertIds = changeIds.filter((id) => {
    const current = currentById.get(id);
    const draft = changeSelection[id]!;
    return (
      !current ||
      !sameMoney(current.insuredAmount, draft.insuredAmount) ||
      !sameMoney(current.deductibleAmount, draft.deductibleAmount) ||
      !sameMoney(current.premiumAmount, draft.premiumAmount)
    );
  });
  const removeIds = [...currentById.keys()].filter((id) => !(id in changeSelection));

  const coverageInput = (selection: Record<string, CoverageDraft>, id: string) => {
    const draft = selection[id]!;
    return {
      coverageId: id,
      insuredAmount: draft.insuredAmount,
      deductibleAmount: draft.deductibleAmount || undefined,
      premiumAmount: draft.premiumAmount || undefined,
    };
  };

  const buildChanges = (): Record<string, unknown> => {
    switch (type) {
      case 'CADASTRAL':
        return {
          fields: rows.map((row) => ({
            field: row.field,
            from: row.from.trim() ? row.from : null,
            to: row.to,
          })),
        };
      case 'ITEM_INCLUSION':
        return {
          coveredItemId: coveredItemId ?? undefined,
          coverages: inclusionIds.map((id) => coverageInput(inclusionSelection, id)),
        };
      case 'ITEM_EXCLUSION':
        return { policyItemId: policyItemId ?? undefined };
      case 'COVERAGE_CHANGE':
        return {
          policyItemId: policyItemId ?? undefined,
          upsert: upsertIds.map((id) => coverageInput(changeSelection, id)),
          remove: removeIds,
        };
      case 'PREMIUM_ADJUSTMENT':
        return {};
    }
  };

  const premiumDelta =
    currentEffect === 'none' ? '0' : `${currentEffect === 'refund' ? '-' : ''}${amount || '0'}`;
  const isCharge = currentEffect === 'charge';

  /** Caminho de um problema (`changes.coverages.0.insuredAmount`...) → chave do erro na tela. */
  const keyOf = (path: (string | number)[]): string => {
    const [first, ...rest] = path;
    if (first !== 'changes') return String(first ?? 'description');
    const [part, index, field] = rest;
    if (type === 'CADASTRAL') {
      if (part === 'fields' && typeof index === 'number' && typeof field === 'string') {
        return `fields.${rows[index]?.key}.${field}`;
      }
      return 'fields';
    }
    if (type === 'ITEM_INCLUSION' && part === 'coveredItemId') return 'coveredItemId';
    if (part === 'policyItemId') return 'policyItemId';
    if (typeof index === 'number' && typeof field === 'string') {
      const id = part === 'coverages' ? inclusionIds[index] : upsertIds[index];
      if (id) return `${id}.${field}`;
    }
    return 'coverages';
  };

  const issuesToErrors = (issues: { path: (string | number)[]; message: string }[]): Errors => {
    const out: Errors = {};
    for (const issue of issues) {
      const key = keyOf(issue.path);
      out[key] ??= translateKnownMessage(issue.message);
    }
    return out;
  };

  const focusFirstError = () => {
    requestAnimationFrame(() => {
      document
        .querySelector<HTMLElement>(`[id="${formId}"] [aria-invalid="true"]`)
        ?.focus({ preventScroll: false });
    });
  };

  const submit = async () => {
    const local: Errors = {};
    if (currentEffect !== 'none' && !(Number(amount) > 0)) {
      local.premiumDelta = 'Informe o valor da diferença de prêmio.';
    }
    if (type === 'COVERAGE_CHANGE' && chosenItem && upsertIds.length + removeIds.length === 0) {
      local.coverages = 'Altere, inclua ou remova ao menos uma cobertura do item.';
    }

    const body = {
      policyId: policy.id,
      type,
      description,
      effectiveDate,
      premiumDelta,
      installmentsCount: isCharge ? installmentsCount : null,
      firstDueDate: isCharge ? firstDueDate || undefined : null,
      changes: buildChanges(),
    };
    const parsed = endorsementCreateBodySchema.safeParse(body);
    if (!parsed.success || Object.keys(local).length > 0) {
      setErrors({
        ...(parsed.success
          ? {}
          : issuesToErrors(
              parsed.error.issues.map((i) => ({
                path: i.path as (string | number)[],
                message: i.message,
              })),
            )),
        ...local,
      });
      focusFirstError();
      return;
    }

    setPending(true);
    try {
      const data = parsed.data;
      const saved = editing
        ? await api<EndorsementResponse>(`/endorsements/${endorsement.id}`, {
            method: 'PATCH',
            body: {
              description: data.description,
              effectiveDate: data.effectiveDate,
              premiumDelta: data.premiumDelta,
              installmentsCount: data.installmentsCount ?? null,
              firstDueDate: data.firstDueDate ?? null,
              changes: data.changes as Record<string, unknown>,
            } satisfies EndorsementUpdateBody,
          })
        : await api<EndorsementResponse>('/endorsements', { method: 'POST', body: data });
      await Promise.all(
        [RESOURCES.endorsements, RESOURCES.policies].map((name) =>
          queryClient.invalidateQueries({ queryKey: [name] }),
        ),
      );
      toast.success(
        editing
          ? 'Endosso atualizado.'
          : { title: 'Endosso registrado.', description: `Rascunho nº ${saved.number}.` },
      );
      router.push(`/endorsements/${saved.id}`);
    } catch (error) {
      if (error instanceof ApiError && error.fieldIssues.length > 0) {
        setErrors(
          issuesToErrors(
            error.fieldIssues.map((issue) => ({
              path: issue.path.split('.').map((p) => (/^\d+$/.test(p) ? Number(p) : p)),
              message: issue.message,
            })),
          ),
        );
        focusFirstError();
      } else if (error instanceof ApiError && error.status === 422) {
        const rule = ERROR_RULES.find((r) => r.match.test(error.message));
        if (rule) {
          setErrors({ [rule.field]: error.message });
          focusFirstError();
        } else {
          toast.error(error.message);
        }
      } else {
        toast.error(errorMessage(error));
      }
    } finally {
      setPending(false);
    }
  };

  const activeCoveredIds = activeItems.map((item) => item.coveredItem.id);
  const cancelHref = editing ? `/endorsements/${endorsement.id}` : `/policies/${policy.id}`;

  return (
    <form
      id={formId}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
      className="flex flex-col gap-6"
    >
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem] xl:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="flex min-w-0 flex-col gap-6">
          <Card>
            <CardHeader
              title="Tipo do endosso"
              description={
                editing
                  ? 'O tipo não muda depois de criado; para outro tipo, cancele e registre um novo.'
                  : 'Cada tipo pede as próprias informações em "O que muda".'
              }
            />
            <div
              role="radiogroup"
              aria-label="Tipo do endosso"
              className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3"
            >
              {ENDORSEMENT_TYPES.map((value) => {
                const selected = value === type;
                const meta = ENDORSEMENT_TYPE_META[value];
                return (
                  <button
                    key={value}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    disabled={editing && !selected}
                    onClick={() => chooseType(value)}
                    className={cn(
                      'group flex flex-col gap-3 rounded-2xl border p-4 text-left transition-all duration-200 focus-visible:ring-4 focus-visible:ring-emerald-500/15 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50',
                      selected
                        ? 'border-emerald-500/40 bg-emerald-50/50 shadow-sm shadow-emerald-900/5'
                        : 'border-forest-900/10 hover:-translate-y-0.5 hover:border-emerald-500/30 hover:bg-forest-50',
                    )}
                  >
                    <span className="flex items-center justify-between gap-3">
                      <span
                        className={cn(
                          'flex size-10 items-center justify-center rounded-xl border transition-colors',
                          selected
                            ? 'border-emerald-500/20 bg-white text-emerald-700'
                            : 'border-forest-900/5 bg-forest-50 text-forest-600 group-hover:text-emerald-700',
                        )}
                      >
                        <Icon name={meta.icon} size={20} />
                      </span>
                      <span
                        aria-hidden
                        className={cn(
                          'flex size-5 items-center justify-center rounded-full border transition-colors',
                          selected ? 'border-emerald-500 bg-emerald-500' : 'border-forest-900/20',
                        )}
                      >
                        {selected && <span className="size-2 rounded-full bg-white" />}
                      </span>
                    </span>
                    <span>
                      <span className="block text-sm font-medium text-forest-950">
                        {ENDORSEMENT_TYPE_LABELS[value]}
                      </span>
                      <span className="mt-0.5 block text-xs leading-relaxed text-forest-600">
                        {meta.hint}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          </Card>

          <Card>
            <CardHeader title="Dados do endosso" />
            <div className="grid gap-5 sm:grid-cols-2">
              <Field
                label="Data de efeito"
                hint={`Dentro da vigência: ${formatTerm(policy.startDate, policy.endDate)}.`}
                error={errors.effectiveDate}
              >
                <DateInput
                  min={policy.startDate}
                  max={policy.endDate}
                  value={effectiveDate}
                  onChange={(event) => {
                    setEffectiveDate(event.target.value);
                    clearError('effectiveDate');
                  }}
                />
              </Field>
              <Field
                label="Descrição"
                error={errors.description}
                hint="O que o cliente pediu e o que a seguradora vai alterar."
                className="sm:col-span-2"
              >
                <Textarea
                  rows={3}
                  value={description}
                  onChange={(event) => {
                    setDescription(event.target.value);
                    clearError('description');
                  }}
                />
              </Field>
            </div>
          </Card>

          <Card>
            <CardHeader title="O que muda" description={ENDORSEMENT_TYPE_META[type].hint} />

            {type === 'CADASTRAL' && (
              <div className="flex flex-col gap-4">
                {errors.fields && (
                  <p className="flex items-start gap-1.5 text-xs font-medium text-danger-700">
                    <Icon name="lucide:circle-alert" size={14} className="mt-px shrink-0" />
                    {errors.fields}
                  </p>
                )}
                {rows.map((row, index) => (
                  <div
                    key={row.key}
                    className="grid gap-4 rounded-2xl border border-forest-900/5 bg-forest-50/50 p-4 sm:grid-cols-[1fr_1fr_1fr_auto] sm:items-start"
                  >
                    {(['field', 'from', 'to'] as const).map((name) => (
                      <Field
                        key={name}
                        label={
                          name === 'field'
                            ? 'Campo'
                            : name === 'from'
                              ? 'Valor anterior'
                              : 'Novo valor'
                        }
                        optional={name === 'from'}
                        error={errors[`fields.${row.key}.${name}`]}
                      >
                        <Input
                          value={row[name]}
                          placeholder={name === 'field' ? 'Ex.: Endereço de pernoite' : undefined}
                          onChange={(event) => {
                            const value = event.target.value;
                            setRows((current) =>
                              current.map((r) => (r.key === row.key ? { ...r, [name]: value } : r)),
                            );
                            clearError(`fields.${row.key}.${name}`, 'fields');
                          }}
                        />
                      </Field>
                    ))}
                    <div className="flex justify-end sm:pt-7">
                      <RowAction
                        icon="lucide:trash-2"
                        label={`Remover o campo ${index + 1}`}
                        danger
                        onClick={() =>
                          setRows((current) =>
                            current.length === 1
                              ? [{ key: row.key, field: '', from: '', to: '' }]
                              : current.filter((r) => r.key !== row.key),
                          )
                        }
                      />
                    </div>
                  </div>
                ))}
                <div>
                  <Button
                    variant="secondary"
                    size="sm"
                    icon="lucide:plus"
                    onClick={() => {
                      setRows((current) => [
                        ...current,
                        { key: rowSeq, field: '', from: '', to: '' },
                      ]);
                      setRowSeq((n) => n + 1);
                    }}
                  >
                    Adicionar campo
                  </Button>
                </div>
              </div>
            )}

            {type === 'ITEM_INCLUSION' && (
              <div className="flex flex-col gap-6">
                <Field
                  label="Item coberto"
                  hint="Itens ativos do cliente que não estão ativos na apólice."
                  error={errors.coveredItemId}
                >
                  <AsyncSelect
                    value={coveredItemId}
                    selected={
                      editingCovered.data
                        ? {
                            value: editingCovered.data.id,
                            label: editingCovered.data.description,
                          }
                        : null
                    }
                    onChange={(option) => {
                      setCoveredItemId(option?.value ?? null);
                      clearError('coveredItemId');
                    }}
                    loadOptions={loadCoveredItems(
                      policy.client.id,
                      activeCoveredIds,
                      'Já está ativo na apólice',
                    )}
                    queryKey={['covered-items', 'select', policy.client.id, 'endorsement']}
                    placeholder="Selecione o item"
                    searchPlaceholder="Buscar pela descrição, placa..."
                    emptyText="Nenhum item ativo encontrado para este cliente."
                    clearable={false}
                  />
                </Field>
                <CoveragePicker
                  legend={<>Coberturas de {line.data?.name ?? policy.line.name}</>}
                  catalog={inclusionCatalog}
                  selection={inclusionSelection}
                  errors={errors}
                  loading={line.isPending}
                  onToggle={toggleIn(setInclusionSelection)}
                  onAmount={amountIn(setInclusionSelection)}
                />
              </div>
            )}

            {type === 'ITEM_EXCLUSION' && (
              <PolicyItemChoice
                label="Item a excluir"
                items={activeItems}
                value={policyItemId}
                onChange={chooseItem}
                error={errors.policyItemId}
              />
            )}

            {type === 'COVERAGE_CHANGE' && (
              <div className="flex flex-col gap-6">
                <PolicyItemChoice
                  label="Item da apólice"
                  items={activeItems}
                  value={policyItemId}
                  onChange={chooseItem}
                  error={errors.policyItemId}
                />
                {chosenItem && (
                  <>
                    <CoveragePicker
                      legend={
                        <>
                          Coberturas de {chosenItem.coveredItem.description}{' '}
                          <span className="font-normal text-forest-600">
                            (desmarque para remover)
                          </span>
                        </>
                      }
                      catalog={changeCatalog}
                      selection={changeSelection}
                      errors={errors}
                      loading={line.isPending}
                      onToggle={toggleIn(setChangeSelection, currentDrafts)}
                      onAmount={amountIn(setChangeSelection)}
                      badge={(coverage) =>
                        currentById.has(coverage.coverageId) ? (
                          removeIds.includes(coverage.coverageId) ? (
                            <Badge tone="danger">Remover</Badge>
                          ) : upsertIds.includes(coverage.coverageId) ? (
                            <Badge tone="warning">Alterar</Badge>
                          ) : (
                            <Badge tone="forest">Atual</Badge>
                          )
                        ) : coverage.coverageId in changeSelection ? (
                          <Badge tone="emerald">Incluir</Badge>
                        ) : null
                      }
                    />
                  </>
                )}
              </div>
            )}

            {type === 'PREMIUM_ADJUSTMENT' && (
              <p className="flex items-start gap-3 rounded-2xl border border-forest-900/5 bg-forest-50 p-4 text-sm text-forest-800">
                <Icon name="lucide:info" size={18} className="mt-0.5 shrink-0 text-forest-600" />
                Itens e coberturas continuam iguais; informe abaixo a cobrança ou a restituição.
              </p>
            )}
          </Card>

          <Card>
            <CardHeader title="Efeito financeiro" description={EFFECT_HINTS[currentEffect]} />
            <div className="flex flex-col gap-5">
              <Segmented<Effect>
                label="Efeito financeiro"
                value={currentEffect}
                onChange={(value) => {
                  setEffect(value);
                  clearError('premiumDelta', 'installmentsCount', 'firstDueDate');
                }}
                options={effectOptions}
                className="self-start"
              />
              {currentEffect !== 'none' && (
                <div className="grid gap-5 sm:grid-cols-2">
                  <Field
                    label={
                      currentEffect === 'charge'
                        ? 'Prêmio líquido adicional'
                        : 'Prêmio líquido a restituir'
                    }
                    error={errors.premiumDelta}
                    className="sm:col-span-2"
                  >
                    <MoneyInput
                      value={amount}
                      onValueChange={(value) => {
                        setAmount(value);
                        clearError('premiumDelta');
                      }}
                    />
                  </Field>
                  {isCharge && (
                    <>
                      <Field label="Parcelas" error={errors.installmentsCount}>
                        <Select
                          options={INSTALLMENTS_COUNT_OPTIONS}
                          value={installmentsCount}
                          onChange={(event) => {
                            setInstallmentsCount(event.target.value);
                            clearError('installmentsCount');
                          }}
                        />
                      </Field>
                      <Field label="1º vencimento" error={errors.firstDueDate}>
                        <DateInput
                          value={firstDueDate}
                          onChange={(event) => {
                            setFirstDueDate(event.target.value);
                            clearError('firstDueDate', 'installmentsCount');
                          }}
                        />
                      </Field>
                    </>
                  )}
                </div>
              )}
              {currentEffect === 'none' && errors.premiumDelta && (
                <p className="flex items-start gap-1.5 text-xs font-medium text-danger-700">
                  <Icon name="lucide:circle-alert" size={14} className="mt-px shrink-0" />
                  {errors.premiumDelta}
                </p>
              )}
            </div>
          </Card>
        </div>

        <div className="lg:sticky lg:top-24">
          <PolicyPanel
            policy={policy}
            note={
              <>
                IOF e total do endosso são calculados pelo sistema ao salvar, com a alíquota do ramo{' '}
                {policy.line.name}.
              </>
            }
          />
        </div>
      </div>

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <ButtonLink href={cancelHref} variant="ghost">
          Cancelar
        </ButtonLink>
        <Button type="submit" variant="dark" icon="lucide:check" loading={pending}>
          {editing ? 'Salvar alterações' : 'Salvar rascunho'}
        </Button>
      </div>
    </form>
  );
}
