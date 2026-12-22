'use client';

// Diálogos das etapas do funil (PRD, seção 8.13): criar e editar (nome e cor da paleta) e excluir.
// Etapa com negociações exige o destino (outra etapa aberta): a API move os cards para o fim dela
// na mesma transação, então nenhuma negociação se perde.
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import {
  stageCreateBodySchema,
  stageUpdateBodySchema,
  type StageColor,
  type StageCreateBody,
  type StageResponse,
  type StageUpdateBody,
} from '@brokia/shared';
import { StageColorPicker } from '@/components/crm/stage';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Dialog } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { toast } from '@/components/ui/toast';
import { useResourceMutation } from '@/hooks/use-resource';
import { ApiError, errorMessage } from '@/lib/api-error';
import { handleFormError } from '@/lib/form-errors';
import { formResolver } from '@/lib/form-resolver';
import { RESOURCES } from '@/lib/query-client';

const FORM_ID = 'stage-form';

interface StageFormValues {
  name: string;
  color: StageColor | null;
}

export function StageDialog({
  stage,
  onClose,
}: {
  /** Sem etapa: cadastro. */
  stage?: StageResponse;
  onClose: () => void;
}) {
  const editing = !!stage;
  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<StageFormValues, unknown, StageCreateBody | StageUpdateBody>({
    resolver: formResolver<StageFormValues, StageCreateBody | StageUpdateBody>(
      editing ? stageUpdateBodySchema : stageCreateBodySchema,
      (values) => ({ name: values.name, color: values.color ?? undefined }),
    ),
    defaultValues: { name: stage?.name ?? '', color: stage?.color ?? 'forest-500' },
  });

  const save = useResourceMutation<StageResponse, StageCreateBody | StageUpdateBody>(
    RESOURCES.pipeline,
    (body) =>
      editing
        ? { path: `/crm/stages/${stage.id}`, method: 'PATCH', body }
        : { path: '/crm/stages', method: 'POST', body },
    {
      alsoInvalidate: [RESOURCES.board, RESOURCES.deals],
      onSuccess: (saved) => {
        toast.success(editing ? 'Etapa atualizada.' : `Etapa ${saved.name} criada.`);
        onClose();
      },
      onError: (error) =>
        handleFormError(error, setError, ['name', 'color'], [{ status: 409, field: 'name' }]),
    },
  );

  return (
    <Dialog
      open
      onClose={() => {
        if (!save.isPending) onClose();
      }}
      title={editing ? 'Editar etapa' : 'Nova etapa'}
      description={
        editing
          ? undefined
          : 'A etapa entra depois da última etapa aberta; arraste para mudar a ordem.'
      }
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={save.isPending}>
            Cancelar
          </Button>
          <Button
            type="submit"
            form={FORM_ID}
            variant="dark"
            icon="lucide:check"
            loading={save.isPending}
          >
            {editing ? 'Salvar' : 'Criar etapa'}
          </Button>
        </>
      }
    >
      <form
        id={FORM_ID}
        onSubmit={handleSubmit((body) => save.mutate(body))}
        noValidate
        className="flex flex-col gap-5"
      >
        <Field
          label="Nome"
          hint="Até 40 caracteres, sem repetir outra etapa."
          error={errors.name?.message}
        >
          <Input autoComplete="off" maxLength={40} {...register('name')} />
        </Field>
        <Field label="Cor" error={errors.color?.message}>
          <Controller
            control={control}
            name="color"
            render={({ field }) => (
              <StageColorPicker
                value={field.value}
                onChange={field.onChange}
                invalid={!!errors.color}
              />
            )}
          />
        </Field>
      </form>
    </Dialog>
  );
}

export function DeleteStageDialog({
  stage,
  stages,
  onClose,
}: {
  stage: StageResponse;
  stages: StageResponse[];
  onClose: () => void;
}) {
  const targets = stages.filter((s) => s.kind === 'OPEN' && s.id !== stage.id);
  const [targetId, setTargetId] = useState('');
  const [needsTarget, setNeedsTarget] = useState(stage.dealsCount > 0);
  const [targetError, setTargetError] = useState<string | null>(null);

  const remove = useResourceMutation<void, string | null>(
    RESOURCES.pipeline,
    (target) => ({
      path: `/crm/stages/${stage.id}`,
      method: 'DELETE',
      query: { targetStageId: target },
    }),
    {
      alsoInvalidate: [RESOURCES.board, RESOURCES.deals],
      onSuccess: () => {
        toast.success(`Etapa ${stage.name} excluída.`);
        onClose();
      },
      onError: (error) => {
        // Negociações entraram na etapa depois de abrir o diálogo: agora o destino é obrigatório.
        if (error instanceof ApiError && error.status === 409) {
          setNeedsTarget(true);
          setTargetError(errorMessage(error));
          return;
        }
        toast.error(errorMessage(error));
      },
    },
  );

  if (!needsTarget) {
    return (
      <ConfirmDialog
        open
        onClose={onClose}
        onConfirm={() => remove.mutate(null)}
        loading={remove.isPending}
        tone="danger"
        title="Excluir etapa"
        description={
          <>
            A etapa <b className="font-medium text-forest-950">{stage.name}</b> está vazia e sai do
            funil.
          </>
        }
        confirmLabel="Excluir etapa"
      />
    );
  }

  const submit = () => {
    if (!targetId) {
      setTargetError('Escolha a etapa que vai receber as negociações.');
      return;
    }
    setTargetError(null);
    remove.mutate(targetId);
  };

  return (
    <Dialog
      open
      onClose={() => {
        if (!remove.isPending) onClose();
      }}
      size="sm"
      title="Excluir etapa"
      description={
        <>
          <b className="font-medium text-forest-950">{stage.name}</b> tem{' '}
          {stage.dealsCount > 0
            ? `${stage.dealsCount} ${stage.dealsCount === 1 ? 'negociação' : 'negociações'}`
            : 'negociações'}
          . Escolha para onde elas vão: entram no fim da etapa escolhida, na mesma ordem.
        </>
      }
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={remove.isPending}>
            Cancelar
          </Button>
          <Button
            variant="danger"
            icon="lucide:trash-2"
            loading={remove.isPending}
            onClick={submit}
          >
            Mover e excluir
          </Button>
        </>
      }
    >
      <Field label="Mover as negociações para" error={targetError ?? undefined}>
        <Select
          value={targetId}
          onChange={(event) => {
            setTargetId(event.target.value);
            setTargetError(null);
          }}
          placeholder="Selecione a etapa"
          options={targets.map((s) => ({ value: s.id, label: s.name }))}
        />
      </Field>
    </Dialog>
  );
}
