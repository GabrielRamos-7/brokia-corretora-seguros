'use client';

// Formulário de item coberto por tipo (PRD, seção 8.6), em painel lateral: no cadastro escolhe o
// tipo; na edição o tipo e o cliente ficam fixos. `details` é validado pelo schema do tipo em
// @brokia/shared (o mesmo da API) e os erros do servidor (`details.<campo>`) voltam ao campo.
import { zodResolver } from '@hookform/resolvers/zod';
import {
  Controller,
  useForm,
  useWatch,
  type Control,
  type Resolver,
  type UseFormRegister,
} from 'react-hook-form';
import { z } from 'zod';
import {
  COVERED_ITEM_TYPE_LABELS,
  COVERED_ITEM_TYPES,
  coveredItemDetailsSchemas,
  type CoveredItemResponse,
  type CoveredItemType,
} from '@brokia/shared';
import { DateInput } from '@/components/forms/date-input';
import { DocumentInput } from '@/components/forms/document-input';
import { PlateInput, ZipCodeInput } from '@/components/forms/masked-input';
import { MoneyInput } from '@/components/forms/money-input';
import { Field } from '@/components/ui/field';
import { Icon } from '@/components/ui/icon';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { toast } from '@/components/ui/toast';
import { useResourceMutation } from '@/hooks/use-resource';
import { cn } from '@/lib/cn';
import { handleFormError } from '@/lib/form-errors';
import { UF_OPTIONS } from '@/lib/options';
import { RESOURCES } from '@/lib/query-client';
import {
  cleanDetails,
  COVERED_ITEM_ICONS,
  DETAIL_FIELDS,
  detailsToForm,
  type DetailField,
} from './fields';

interface CoveredItemFormValues {
  type: CoveredItemType;
  description: string;
  details: Record<string, string>;
}

interface CoveredItemOutput {
  description: string;
  details: Record<string, unknown>;
}

const descriptionSchema = z.string().trim().min(2).max(200);

/** Schema escolhido pelo tipo do momento (o tipo pode mudar durante o cadastro). */
const resolver: Resolver<CoveredItemFormValues, unknown, CoveredItemOutput> = (
  values,
  context,
  options,
) => {
  const schema = z.object({
    description: descriptionSchema,
    details: z.preprocess(
      (d) => cleanDetails(d as Record<string, string>),
      coveredItemDetailsSchemas[values.type],
    ),
  });
  const run = zodResolver(schema) as unknown as Resolver<
    CoveredItemFormValues,
    unknown,
    CoveredItemOutput
  >;
  return run(values, context, options);
};

export const COVERED_ITEM_FORM_ID = 'covered-item-form';

export interface CoveredItemFormProps {
  /** Cadastro: cliente dono do item. */
  clientId?: string;
  /** Edição: o item atual. */
  item?: CoveredItemResponse;
  onSaved: (item: CoveredItemResponse) => void;
  onPendingChange?: (pending: boolean) => void;
}

function DetailInput({
  field,
  control,
  register,
}: {
  field: DetailField;
  control: Control<CoveredItemFormValues, unknown, CoveredItemOutput>;
  register: UseFormRegister<CoveredItemFormValues>;
}) {
  const name = `details.${field.name}` as const;
  switch (field.kind) {
    case 'plate':
    case 'zip':
    case 'money':
    case 'cpf':
      return (
        <Controller
          control={control}
          name={name}
          render={({ field: f }) => {
            const common = { value: f.value ?? '', onValueChange: f.onChange, onBlur: f.onBlur };
            if (field.kind === 'plate') return <PlateInput {...common} />;
            if (field.kind === 'zip') return <ZipCodeInput {...common} />;
            if (field.kind === 'money') return <MoneyInput {...common} />;
            return <DocumentInput kind="cpf" {...common} value={f.value ?? ''} />;
          }}
        />
      );
    case 'date':
      return <DateInput {...register(name)} />;
    case 'uf':
      return <Select options={[{ value: '', label: '—' }, ...UF_OPTIONS]} {...register(name)} />;
    case 'select':
      return (
        <Select
          options={[{ value: '', label: '—' }, ...(field.options ?? [])]}
          {...register(name)}
        />
      );
    case 'year':
      return (
        <Input
          inputMode="numeric"
          maxLength={4}
          placeholder="AAAA"
          className="font-mono"
          {...register(name)}
        />
      );
    case 'number':
      return <Input inputMode="numeric" maxLength={2} className="font-mono" {...register(name)} />;
    case 'chassis':
      return (
        <Input
          autoCapitalize="characters"
          spellCheck={false}
          maxLength={17}
          placeholder={field.placeholder}
          className="font-mono tracking-wider uppercase"
          {...register(name)}
        />
      );
    default:
      return <Input placeholder={field.placeholder} {...register(name)} />;
  }
}

export function CoveredItemForm({
  clientId,
  item,
  onSaved,
  onPendingChange,
}: CoveredItemFormProps) {
  const editing = !!item;
  const {
    register,
    control,
    handleSubmit,
    setError,
    setValue,
    clearErrors,
    formState: { errors },
  } = useForm<CoveredItemFormValues, unknown, CoveredItemOutput>({
    resolver,
    defaultValues: {
      type: item?.type ?? 'VEHICLE',
      description: item?.description ?? '',
      details: item ? detailsToForm(item.type, item.details) : detailsToForm('VEHICLE', {}),
    },
  });
  const type = useWatch({ control, name: 'type' });
  const fields = DETAIL_FIELDS[type];
  const knownFields = ['description', ...fields.map((f) => `details.${f.name}`)];

  const mutation = useResourceMutation<CoveredItemResponse, CoveredItemOutput>(
    RESOURCES.coveredItems,
    (body) =>
      editing
        ? { path: `/covered-items/${item.id}`, method: 'PATCH', body }
        : { path: '/covered-items', method: 'POST', body: { clientId, type, ...body } },
    {
      alsoInvalidate: [RESOURCES.clients],
      onMutate: () => onPendingChange?.(true),
      onSettled: () => onPendingChange?.(false),
      onSuccess: (saved) => {
        toast.success(editing ? 'Item atualizado.' : 'Item cadastrado.');
        onSaved(saved);
      },
      onError: (error) => handleFormError(error, setError, knownFields),
    },
  );

  const detailErrors = errors.details as
    Record<string, { message?: string } | undefined> | undefined;

  return (
    <form
      id={COVERED_ITEM_FORM_ID}
      onSubmit={handleSubmit((body) => mutation.mutate(body))}
      noValidate
      className="flex flex-col gap-6"
    >
      {!editing && (
        <fieldset>
          <legend className="mb-3 text-sm font-medium text-forest-800">Tipo de item</legend>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {COVERED_ITEM_TYPES.map((value) => {
              const selected = value === type;
              return (
                <button
                  key={value}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => {
                    if (selected) return;
                    setValue('type', value);
                    setValue('details', detailsToForm(value, {}));
                    clearErrors('details');
                  }}
                  className={cn(
                    'flex flex-col items-center gap-2 rounded-2xl border px-2 py-3 text-xs font-medium transition-all duration-200',
                    selected
                      ? 'border-emerald-500/40 bg-emerald-50 text-emerald-800 shadow-sm'
                      : 'border-forest-900/10 text-forest-700 hover:border-forest-900/20 hover:bg-forest-50',
                  )}
                >
                  <Icon
                    name={COVERED_ITEM_ICONS[value]}
                    size={20}
                    className={selected ? 'text-emerald-700' : 'text-forest-500'}
                  />
                  {COVERED_ITEM_TYPE_LABELS[value]}
                </button>
              );
            })}
          </div>
        </fieldset>
      )}

      <Field
        label="Descrição do item"
        hint="Como o item aparece nas propostas e apólices (ex.: Honda Civic 2020 prata)."
        error={errors.description?.message}
      >
        <Input autoComplete="off" {...register('description')} />
      </Field>

      <div className="grid gap-5 sm:grid-cols-2">
        {fields.map((field) => (
          <Field
            key={`${type}-${field.name}`}
            label={field.label}
            optional={!field.required && field.name !== 'plate'}
            hint={field.hint}
            error={detailErrors?.[field.name]?.message}
            className={cn(field.wide && 'sm:col-span-2')}
          >
            <DetailInput field={field} control={control} register={register} />
          </Field>
        ))}
      </div>
    </form>
  );
}
