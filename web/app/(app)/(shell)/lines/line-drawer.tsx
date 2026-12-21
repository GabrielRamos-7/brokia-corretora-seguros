'use client';

// Ramo em painel lateral (PRD, seção 8.4): código (2–10 caracteres A-Z, 0-9 e _), nome e IOF.
// Código e nome únicos na corretora são checados pela API (409, voltam ao campo).
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import {
  lineCreateBodySchema,
  lineUpdateBodySchema,
  type LineCreateBody,
  type LineResponse,
  type LineUpdateBody,
} from '@brokia/shared';
import { PercentInput } from '@/components/forms/percent-input';
import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { toast } from '@/components/ui/toast';
import { useResourceMutation } from '@/hooks/use-resource';
import { handleFormError, type FieldErrorRule } from '@/lib/form-errors';
import { formResolver } from '@/lib/form-resolver';
import { RESOURCES } from '@/lib/query-client';

const FORM_ID = 'line-form';

interface LineFormValues {
  code: string;
  name: string;
  description: string;
  iofRatePercent: string;
}

const FIELDS = ['code', 'name', 'description', 'iofRatePercent'];
const ERROR_RULES: FieldErrorRule[] = [
  { status: 409, match: /código/i, field: 'code' },
  { status: 409, field: 'name' },
];

function LineForm({
  line,
  onSaved,
  onPendingChange,
}: {
  line?: LineResponse;
  onSaved: (line: LineResponse) => void;
  onPendingChange: (pending: boolean) => void;
}) {
  const editing = !!line;
  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<LineFormValues, unknown, LineCreateBody | LineUpdateBody>({
    resolver: formResolver<LineFormValues, LineCreateBody | LineUpdateBody>(
      editing ? lineUpdateBodySchema : lineCreateBodySchema,
    ),
    defaultValues: {
      code: line?.code ?? '',
      name: line?.name ?? '',
      description: line?.description ?? '',
      iofRatePercent: line?.iofRatePercent ?? '',
    },
  });

  const mutation = useResourceMutation<LineResponse, LineCreateBody | LineUpdateBody>(
    RESOURCES.lines,
    (body) =>
      editing
        ? { path: `/lines/${line.id}`, method: 'PATCH', body }
        : { path: '/lines', method: 'POST', body },
    {
      alsoInvalidate: [RESOURCES.coverages],
      onMutate: () => onPendingChange(true),
      onSettled: () => onPendingChange(false),
      onSuccess: (saved) => {
        toast.success(editing ? 'Ramo atualizado.' : 'Ramo cadastrado.');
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
      <div className="grid gap-5 sm:grid-cols-[10rem_1fr]">
        <Field label="Código" hint="Ex.: AUTO, RE, VIDA." error={errors.code?.message}>
          <Input
            autoCapitalize="characters"
            spellCheck={false}
            maxLength={10}
            className="font-mono uppercase"
            {...register('code')}
          />
        </Field>
        <Field label="Nome" error={errors.name?.message}>
          <Input {...register('name')} />
        </Field>
      </div>
      <Field
        label="Alíquota de IOF"
        hint="Alíquota padrão do ramo, de 0% a 100%. Confira a tabela vigente."
        error={errors.iofRatePercent?.message}
      >
        <Controller
          control={control}
          name="iofRatePercent"
          render={({ field }) => (
            <PercentInput
              value={field.value}
              onValueChange={field.onChange}
              onBlur={field.onBlur}
            />
          )}
        />
      </Field>
      <Field label="Descrição" optional error={errors.description?.message}>
        <Textarea rows={3} {...register('description')} />
      </Field>
    </form>
  );
}

export function LineDrawer({
  open,
  onClose,
  line,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  line?: LineResponse;
  onSaved?: (line: LineResponse) => void;
}) {
  const [pending, setPending] = useState(false);
  const close = () => {
    if (!pending) onClose();
  };
  return (
    <Drawer
      open={open}
      onClose={close}
      title={line ? 'Editar ramo' : 'Novo ramo'}
      footer={
        <>
          <Button variant="ghost" onClick={close} disabled={pending}>
            Cancelar
          </Button>
          <Button type="submit" form={FORM_ID} variant="dark" icon="lucide:check" loading={pending}>
            {line ? 'Salvar alterações' : 'Cadastrar ramo'}
          </Button>
        </>
      }
    >
      <LineForm
        key={line?.updatedAt ?? 'new'}
        line={line}
        onPendingChange={setPending}
        onSaved={(saved) => {
          onClose();
          onSaved?.(saved);
        }}
      />
    </Drawer>
  );
}
