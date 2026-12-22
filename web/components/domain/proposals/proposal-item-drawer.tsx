'use client';

// Painel lateral do item da proposta (PRD, seção 8.7.1): o item coberto do cliente e as coberturas
// do ramo, com importância segurada (obrigatória), franquia e prêmio (opcionais). A cobertura
// básica do ramo já vem marcada; quem decide se o item é válido é a API (o formato é conferido
// com os schemas de @brokia/shared antes do envio).
import { useState } from 'react';
import {
  proposalItemCreateBodySchema,
  proposalItemUpdateBodySchema,
  type CoveredItemResponse,
  type LineDetailResponse,
  type ProposalItemCreateBody,
} from '@brokia/shared';
import { AsyncSelect } from '@/components/forms/async-select';
import { MoneyInput } from '@/components/forms/money-input';
import { loadCoveredItems } from '@/components/domain/option-loaders';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Icon } from '@/components/ui/icon';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { toast } from '@/components/ui/toast';
import { useResourceDetail } from '@/hooks/use-resource';
import { ApiError, errorMessage } from '@/lib/api-error';
import { translateKnownMessage } from '@/lib/api-messages';
import { cn } from '@/lib/cn';
import { RESOURCES } from '@/lib/query-client';
import type { ItemCoverageView, ItemView } from './item-view';

const FORM_ID = 'proposal-item-form';

interface CoverageDraft {
  insuredAmount: string;
  deductibleAmount: string;
  premiumAmount: string;
}

type Errors = Record<string, string>;

export interface ProposalItemDrawerProps {
  open: boolean;
  onClose: () => void;
  clientId: string;
  lineId: string;
  /** Itens cobertos que já estão na proposta (não podem ser escolhidos de novo). */
  takenIds: readonly string[];
  /** Item em edição (o item coberto fica fixo). */
  item?: ItemView | null;
  /** Grava o item; um erro lançado volta para o formulário. */
  onSubmit: (view: ItemView, body: ProposalItemCreateBody) => Promise<void> | void;
}

export function ProposalItemDrawer(props: ProposalItemDrawerProps) {
  const [pending, setPending] = useState(false);
  const { open, onClose, item } = props;
  return (
    <Drawer
      open={open}
      onClose={() => {
        if (!pending) onClose();
      }}
      title={item ? 'Editar item da proposta' : 'Adicionar item à proposta'}
      className="max-w-xl"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={pending}>
            Cancelar
          </Button>
          <Button type="submit" form={FORM_ID} variant="dark" icon="lucide:check" loading={pending}>
            {item ? 'Salvar item' : 'Adicionar item'}
          </Button>
        </>
      }
    >
      <ItemForm {...props} onPendingChange={setPending} />
    </Drawer>
  );
}

function ItemForm({
  clientId,
  lineId,
  takenIds,
  item,
  onSubmit,
  onPendingChange,
}: ProposalItemDrawerProps & { onPendingChange: (pending: boolean) => void }) {
  const editing = !!item;
  const line = useResourceDetail<LineDetailResponse>(RESOURCES.lines, lineId);
  const [coveredItemId, setCoveredItemId] = useState<string | null>(item?.coveredItem.id ?? null);
  const covered = useResourceDetail<CoveredItemResponse>(
    RESOURCES.coveredItems,
    editing ? null : coveredItemId,
  );
  const [selection, setSelection] = useState<Record<string, CoverageDraft>>(() =>
    Object.fromEntries(
      (item?.coverages ?? []).map((c) => [
        c.coverageId,
        {
          insuredAmount: c.insuredAmount,
          deductibleAmount: c.deductibleAmount ?? '',
          premiumAmount: c.premiumAmount ?? '',
        },
      ]),
    ),
  );
  const [notes, setNotes] = useState(item?.notes ?? '');
  const [errors, setErrors] = useState<Errors>({});
  const [seeded, setSeeded] = useState(editing);

  // Coberturas ativas do ramo; as já escolhidas que ficaram inativas continuam visíveis.
  const catalog: ItemCoverageView[] = [
    ...(line.data?.coverages ?? [])
      .filter((c) => c.status === 'ACTIVE')
      .map((c) => ({
        coverageId: c.id,
        code: c.code,
        name: c.name,
        isBasic: c.isBasic,
        insuredAmount: '',
      })),
    ...(item?.coverages ?? []).filter(
      (c) => !line.data?.coverages.some((l) => l.id === c.coverageId && l.status === 'ACTIVE'),
    ),
  ];

  // A básica do ramo já entra marcada num item novo (a API exige quando existe).
  if (!seeded && line.data) {
    setSeeded(true);
    const basic = line.data.coverages.find((c) => c.isBasic && c.status === 'ACTIVE');
    if (basic) {
      setSelection({ [basic.id]: { insuredAmount: '', deductibleAmount: '', premiumAmount: '' } });
    }
  }

  const toggle = (coverageId: string, checked: boolean) => {
    setSelection((current) => {
      const next = { ...current };
      if (checked)
        next[coverageId] = { insuredAmount: '', deductibleAmount: '', premiumAmount: '' };
      else delete next[coverageId];
      return next;
    });
    setErrors((e) => ({ ...e, coverages: '' }));
  };

  const setAmount = (coverageId: string, field: keyof CoverageDraft, value: string) => {
    setSelection((current) => ({
      ...current,
      [coverageId]: { ...current[coverageId]!, [field]: value },
    }));
    setErrors((e) => ({ ...e, [`${coverageId}.${field}`]: '' }));
  };

  // Mantém a ordem do catálogo no corpo enviado (e nos índices dos erros).
  const selectedIds = catalog.map((c) => c.coverageId).filter((id) => id in selection);

  const issuesToErrors = (issues: { path: (string | number)[]; message: string }[]): Errors => {
    const out: Errors = {};
    for (const issue of issues) {
      const [first, index, field] = issue.path;
      let key: string;
      if (first === 'coverages' && typeof index === 'number' && typeof field === 'string') {
        key = `${selectedIds[index]}.${field}`;
        // Campo vazio: a mensagem de formato do schema não ajuda.
        if (field === 'insuredAmount' && !selection[selectedIds[index]!]?.insuredAmount) {
          out[key] ??= 'Informe a importância segurada.';
        }
      } else if (first === 'coverages') {
        key = 'coverages';
      } else {
        key = String(first ?? 'coverages');
      }
      out[key] ??= translateKnownMessage(issue.message);
    }
    return out;
  };

  // Leva o foco ao primeiro campo com erro depois que as mensagens aparecem.
  const focusFirstError = () => {
    requestAnimationFrame(() => {
      document.querySelector<HTMLElement>(`#${FORM_ID} [aria-invalid="true"]`)?.focus();
    });
  };

  const submit = async () => {
    const body = {
      ...(editing ? {} : { coveredItemId: coveredItemId ?? undefined }),
      coverages: selectedIds.map((id) => {
        const draft = selection[id]!;
        return {
          coverageId: id,
          insuredAmount: draft.insuredAmount,
          deductibleAmount: draft.deductibleAmount || undefined,
          premiumAmount: draft.premiumAmount || undefined,
        };
      }),
      notes: notes.trim() ? notes : null,
    };
    const schema = editing ? proposalItemUpdateBodySchema : proposalItemCreateBodySchema;
    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      setErrors(
        issuesToErrors(
          parsed.error.issues.map((i) => ({
            path: i.path as (string | number)[],
            message: i.message,
          })),
        ),
      );
      focusFirstError();
      return;
    }
    const coveredItem = editing
      ? item.coveredItem
      : covered.data && {
          id: covered.data.id,
          type: covered.data.type,
          description: covered.data.description,
          identifier: covered.data.identifier,
        };
    if (!coveredItem) return;

    const output = { ...parsed.data, coveredItemId: coveredItem.id } as ProposalItemCreateBody;
    const view: ItemView = {
      key: item?.key ?? coveredItem.id,
      id: item?.id,
      coveredItem,
      coverages: selectedIds.map((id) => {
        const meta = catalog.find((c) => c.coverageId === id)!;
        const draft = selection[id]!;
        return {
          coverageId: id,
          code: meta.code,
          name: meta.name,
          isBasic: meta.isBasic,
          insuredAmount: draft.insuredAmount,
          deductibleAmount: draft.deductibleAmount || null,
          premiumAmount: draft.premiumAmount || null,
        };
      }),
      notes: output.notes ?? null,
    };

    onPendingChange(true);
    try {
      await onSubmit(view, output);
    } catch (error) {
      if (error instanceof ApiError && error.fieldIssues.length > 0) {
        setErrors(
          issuesToErrors(
            error.fieldIssues.map((issue) => ({
              path: issue.path.split('.').map((part) => (/^\d+$/.test(part) ? Number(part) : part)),
              message: issue.message,
            })),
          ),
        );
        focusFirstError();
      } else {
        toast.error(errorMessage(error));
      }
    } finally {
      onPendingChange(false);
    }
  };

  return (
    <form
      id={FORM_ID}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
      className="flex flex-col gap-6"
    >
      <Field
        label="Item coberto"
        hint={
          editing
            ? 'Para trocar o item, remova-o e adicione outro.'
            : 'Só itens ativos do cliente; cadastre novos na ficha do cliente.'
        }
        error={errors.coveredItemId}
      >
        {editing ? (
          <div className="flex h-12 items-center rounded-xl border border-forest-900/10 bg-forest-50 px-4 text-forest-700">
            {item.coveredItem.description}
          </div>
        ) : (
          <AsyncSelect
            value={coveredItemId}
            onChange={(option) => {
              setCoveredItemId(option?.value ?? null);
              setErrors((e) => ({ ...e, coveredItemId: '' }));
            }}
            loadOptions={loadCoveredItems(clientId, takenIds)}
            queryKey={['covered-items', 'select', clientId, takenIds.join(',')]}
            placeholder="Selecione o item"
            searchPlaceholder="Buscar pela descrição, placa..."
            emptyText="Nenhum item ativo encontrado para este cliente."
            clearable={false}
          />
        )}
      </Field>

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-3 text-sm font-medium text-forest-800">
          Coberturas de {line.data?.name ?? 'ramo'}
        </legend>
        {errors.coverages && (
          <p className="flex items-start gap-1.5 text-xs font-medium text-danger-700">
            <Icon name="lucide:circle-alert" size={14} className="mt-px shrink-0" />
            {errors.coverages}
          </p>
        )}
        {line.isPending ? (
          Array.from({ length: 3 }, (_, i) => <Skeleton key={i} className="h-16" />)
        ) : catalog.length === 0 ? (
          <p className="rounded-2xl border border-warning-200 bg-warning-50 p-4 text-sm text-warning-800">
            Este ramo não tem coberturas ativas. Cadastre-as em Ramos antes de montar o item.
          </p>
        ) : (
          catalog.map((coverage) => {
            const draft = selection[coverage.coverageId];
            const checked = !!draft;
            const inactive = !line.data?.coverages.some(
              (l) => l.id === coverage.coverageId && l.status === 'ACTIVE',
            );
            return (
              <div
                key={coverage.coverageId}
                className={cn(
                  'rounded-2xl border transition-colors duration-200',
                  checked ? 'border-emerald-500/30 bg-emerald-50/40' : 'border-forest-900/10',
                )}
              >
                <label className="flex cursor-pointer items-center gap-3 px-4 py-3">
                  <span className="relative flex size-5 shrink-0 items-center justify-center">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(event) => toggle(coverage.coverageId, event.target.checked)}
                      className="peer size-5 cursor-pointer appearance-none rounded-md border border-forest-900/20 bg-white transition-all checked:border-emerald-500 checked:bg-emerald-500 focus-visible:ring-4 focus-visible:ring-emerald-500/15 focus-visible:outline-none"
                    />
                    <Icon
                      name="lucide:check"
                      size={14}
                      className="pointer-events-none absolute text-forest-950 opacity-0 peer-checked:opacity-100"
                    />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm text-forest-950">{coverage.name}</span>
                    <span className="font-mono text-[11px] text-forest-600">{coverage.code}</span>
                  </span>
                  {coverage.isBasic && <Badge tone="emerald">Básica</Badge>}
                  {inactive && <Badge tone="warning">Inativa</Badge>}
                </label>
                {checked && (
                  <div className="grid gap-4 border-t border-forest-900/5 px-4 py-4 sm:grid-cols-2">
                    <Field
                      label="Importância segurada"
                      error={errors[`${coverage.coverageId}.insuredAmount`]}
                      className="sm:col-span-2"
                    >
                      <MoneyInput
                        value={draft.insuredAmount}
                        onValueChange={(v) => setAmount(coverage.coverageId, 'insuredAmount', v)}
                      />
                    </Field>
                    <Field
                      label="Franquia"
                      optional
                      error={errors[`${coverage.coverageId}.deductibleAmount`]}
                    >
                      <MoneyInput
                        value={draft.deductibleAmount}
                        onValueChange={(v) => setAmount(coverage.coverageId, 'deductibleAmount', v)}
                      />
                    </Field>
                    <Field
                      label="Prêmio da cobertura"
                      optional
                      error={errors[`${coverage.coverageId}.premiumAmount`]}
                    >
                      <MoneyInput
                        value={draft.premiumAmount}
                        onValueChange={(v) => setAmount(coverage.coverageId, 'premiumAmount', v)}
                      />
                    </Field>
                  </div>
                )}
              </div>
            );
          })
        )}
      </fieldset>

      <Field label="Observações do item" optional error={errors.notes}>
        <Textarea rows={3} value={notes} onChange={(event) => setNotes(event.target.value)} />
      </Field>
    </form>
  );
}
