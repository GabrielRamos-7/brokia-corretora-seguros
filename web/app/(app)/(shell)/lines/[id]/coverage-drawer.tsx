'use client';

// Cobertura do catálogo do ramo em painel lateral (PRD, seção 8.4): código único no ramo, nome,
// descrição e "básica" (a que entra em todo item de proposta do ramo). A API recusa uma segunda
// básica ativa (422) e código repetido (409); as duas mensagens voltam ao campo.
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import {
  coverageCreateBodySchema,
  coverageUpdateBodySchema,
  type CoverageCreateBody,
  type CoverageResponse,
  type CoverageUpdateBody,
  type LineDetailResponse,
} from '@brokia/shared';
import { RecordActions } from '@/components/domain/record-actions';
import { RecordStatusBadge } from '@/components/domain/record-status';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Drawer } from '@/components/ui/dialog';
import { DetailList } from '@/components/ui/detail-list';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { toast } from '@/components/ui/toast';
import { usePermissions } from '@/hooks/use-permissions';
import { useResourceMutation } from '@/hooks/use-resource';
import { handleFormError, type FieldErrorRule } from '@/lib/form-errors';
import { formResolver } from '@/lib/form-resolver';
import { RESOURCES } from '@/lib/query-client';

const FORM_ID = 'coverage-form';

export type CatalogCoverage = LineDetailResponse['coverages'][number];

interface CoverageFormValues {
  code: string;
  name: string;
  description: string;
  isBasic: boolean;
}

const FIELDS = ['code', 'name', 'description', 'isBasic'];
const ERROR_RULES: FieldErrorRule[] = [
  { status: 409, field: 'code' },
  { status: 422, match: /básica/i, field: 'isBasic' },
];

function CoverageForm({
  lineId,
  coverage,
  onSaved,
  onPendingChange,
}: {
  lineId: string;
  coverage?: CatalogCoverage;
  onSaved: () => void;
  onPendingChange: (pending: boolean) => void;
}) {
  const editing = !!coverage;
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<CoverageFormValues, unknown, CoverageCreateBody | CoverageUpdateBody>({
    resolver: formResolver<CoverageFormValues, CoverageCreateBody | CoverageUpdateBody>(
      editing ? coverageUpdateBodySchema : coverageCreateBodySchema,
      (values) => (editing ? values : { ...values, lineId }),
    ),
    defaultValues: {
      code: coverage?.code ?? '',
      name: coverage?.name ?? '',
      description: coverage?.description ?? '',
      isBasic: coverage?.isBasic ?? false,
    },
  });

  const mutation = useResourceMutation<CoverageResponse, CoverageCreateBody | CoverageUpdateBody>(
    RESOURCES.coverages,
    (body) =>
      editing
        ? { path: `/coverages/${coverage.id}`, method: 'PATCH', body }
        : { path: '/coverages', method: 'POST', body },
    {
      alsoInvalidate: [RESOURCES.lines],
      onMutate: () => onPendingChange(true),
      onSettled: () => onPendingChange(false),
      onSuccess: () => {
        toast.success(editing ? 'Cobertura atualizada.' : 'Cobertura cadastrada.');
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
      <div className="grid gap-5 sm:grid-cols-[12rem_1fr]">
        <Field label="Código" hint="Único dentro do ramo." error={errors.code?.message}>
          <Input
            autoCapitalize="characters"
            spellCheck={false}
            maxLength={40}
            className="font-mono uppercase"
            {...register('code')}
          />
        </Field>
        <Field label="Nome" error={errors.name?.message}>
          <Input {...register('name')} />
        </Field>
      </div>
      <Field label="Descrição" optional error={errors.description?.message}>
        <Textarea rows={3} {...register('description')} />
      </Field>
      <Checkbox
        label="Cobertura básica"
        description="Entra obrigatoriamente em todo item de proposta deste ramo. O ramo tem uma só básica ativa."
        error={errors.isBasic?.message}
        {...register('isBasic')}
      />
    </form>
  );
}

export function CoverageDrawer({
  open,
  onClose,
  lineId,
  coverage,
}: {
  open: boolean;
  onClose: () => void;
  lineId: string;
  /** Sem cobertura: cadastro. */
  coverage?: CatalogCoverage;
}) {
  const { can } = usePermissions();
  const [pending, setPending] = useState(false);
  const canEdit = coverage ? can('insurer', 'update') : can('insurer', 'create');
  const close = () => {
    if (!pending) onClose();
  };
  return (
    <Drawer
      open={open}
      onClose={close}
      title={!coverage ? 'Nova cobertura' : canEdit ? 'Editar cobertura' : coverage.name}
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
              {coverage ? 'Salvar alterações' : 'Cadastrar cobertura'}
            </Button>
          </>
        ) : (
          <Button variant="ghost" onClick={onClose}>
            Fechar
          </Button>
        )
      }
    >
      {coverage && (
        <div className="mb-6 flex flex-wrap items-center gap-2 border-b border-forest-900/5 pb-5">
          <RecordStatusBadge status={coverage.status} />
          <div className="ml-auto flex flex-wrap gap-1">
            <RecordActions
              resource={RESOURCES.coverages}
              path={`/coverages/${coverage.id}`}
              status={coverage.status}
              noun={{ article: 'a', name: 'cobertura' }}
              canToggle={can('insurer', 'update')}
              canDelete={can('insurer', 'delete')}
              inactivateHint="Coberturas inativas não aparecem para novas propostas, mas continuam nos registros antigos."
              alsoInvalidate={[RESOURCES.lines]}
              onDeleted={onClose}
              size="sm"
            />
          </div>
        </div>
      )}
      {canEdit ? (
        <CoverageForm
          key={coverage?.updatedAt ?? 'new'}
          lineId={lineId}
          coverage={coverage}
          onPendingChange={setPending}
          onSaved={onClose}
        />
      ) : (
        coverage && (
          <DetailList
            items={[
              { label: 'Código', value: coverage.code, mono: true },
              { label: 'Básica', value: coverage.isBasic ? 'Sim' : 'Não' },
              { label: 'Descrição', value: coverage.description, wide: true },
            ]}
          />
        )
      )}
    </Drawer>
  );
}
