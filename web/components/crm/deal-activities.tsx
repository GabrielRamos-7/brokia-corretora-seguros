'use client';

// Atividades da negociação (PRD, seção 8.13): nota, ligação, e-mail, reunião e tarefa, com prazo
// opcional. Tarefas são concluídas e reabertas na lista; editar e concluir só para o autor e os
// papéis com escopo `all` (`canEdit` vem da API, que decide de novo).
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import {
  activityCreateBodySchema,
  DEAL_ACTIVITY_TYPE_LABELS,
  type ActivityCreateBody,
  type ActivityResponse,
  type ActivityUpdateBody,
  type DealActivityType,
} from '@brokia/shared';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { Dialog } from '@/components/ui/dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { Field } from '@/components/ui/field';
import { Icon } from '@/components/ui/icon';
import type { IconName } from '@/components/ui/icons';
import { Input } from '@/components/ui/input';
import { Pagination } from '@/components/ui/pagination';
import { Select } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { toast } from '@/components/ui/toast';
import { useResourceMutation } from '@/hooks/use-resource';
import { api, type Paginated } from '@/lib/api-client';
import { errorMessage } from '@/lib/api-error';
import { cn } from '@/lib/cn';
import { handleFormError } from '@/lib/form-errors';
import { formResolver } from '@/lib/form-resolver';
import { formatDateTime, formatRelative } from '@/lib/format';
import { DEAL_ACTIVITY_TYPE_OPTIONS } from '@/lib/options';
import { RESOURCES } from '@/lib/query-client';

const PAGE_SIZE = 10;
const MAX_CONTENT = 5000;

const TYPE_ICONS: Record<DealActivityType, IconName> = {
  NOTE: 'lucide:sticky-note',
  CALL: 'lucide:phone',
  EMAIL: 'lucide:mail',
  MEETING: 'lucide:users',
  TASK: 'lucide:list-todo',
};

/** Tipos em que o prazo faz sentido (tarefa e reunião agendada). */
const WITH_DUE: DealActivityType[] = ['TASK', 'MEETING'];

/** ISO → valor do `<input type="datetime-local">` no fuso do navegador. */
function toLocalInput(iso: string | null): string {
  if (!iso) return '';
  const date = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** Valor do `datetime-local` → ISO (UTC) ou `null`. */
function fromLocalInput(value: string): string | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

interface ActivityFormValues {
  type: DealActivityType;
  content: string;
  dueAt: string;
}

function ActivityForm({ dealId }: { dealId: string }) {
  const {
    register,
    control,
    handleSubmit,
    reset,
    setError,
    formState: { errors },
  } = useForm<ActivityFormValues, unknown, ActivityCreateBody>({
    resolver: formResolver<ActivityFormValues, ActivityCreateBody>(
      activityCreateBodySchema,
      (values) => ({
        type: values.type,
        content: values.content,
        ...(WITH_DUE.includes(values.type) ? { dueAt: fromLocalInput(values.dueAt) } : {}),
      }),
    ),
    defaultValues: { type: 'NOTE', content: '', dueAt: '' },
  });
  const [type, content] = useWatch({ control, name: ['type', 'content'] });

  const create = useResourceMutation<ActivityResponse, ActivityCreateBody>(
    RESOURCES.dealActivities,
    (body) => ({ path: `/crm/deals/${dealId}/activities`, method: 'POST', body }),
    {
      alsoInvalidate: [RESOURCES.deals, RESOURCES.board],
      onSuccess: (saved) => {
        toast.success('Atividade registrada.');
        reset({ type: saved.type, content: '', dueAt: '' });
      },
      onError: (error) => handleFormError(error, setError, ['type', 'content', 'dueAt']),
    },
  );

  return (
    <form
      onSubmit={handleSubmit((body) => create.mutate(body))}
      noValidate
      className="flex flex-col gap-4 rounded-tile border border-forest-900/5 bg-forest-50 p-4"
    >
      <div className="grid gap-4 sm:grid-cols-[10rem_minmax(0,1fr)]">
        <Field label="Tipo" error={errors.type?.message}>
          <Select options={DEAL_ACTIVITY_TYPE_OPTIONS} {...register('type')} />
        </Field>
        {WITH_DUE.includes(type) ? (
          <Field
            label={type === 'TASK' ? 'Prazo' : 'Data da reunião'}
            optional
            error={errors.dueAt?.message}
          >
            <Input type="datetime-local" {...register('dueAt')} />
          </Field>
        ) : (
          <div className="hidden sm:block" />
        )}
      </div>
      <Field
        label="Descrição"
        hint={`${content.length}/${MAX_CONTENT}`}
        error={errors.content?.message}
      >
        <Textarea
          rows={3}
          maxLength={MAX_CONTENT}
          placeholder={
            type === 'TASK' ? 'Ex.: enviar a cotação revisada' : 'O que foi conversado ou combinado'
          }
          {...register('content')}
        />
      </Field>
      <Button
        type="submit"
        variant="dark"
        icon="lucide:plus"
        loading={create.isPending}
        className="self-end"
      >
        Registrar
      </Button>
    </form>
  );
}

function EditActivityDialog({
  activity,
  onClose,
}: {
  activity: ActivityResponse;
  onClose: () => void;
}) {
  const [content, setContent] = useState(activity.content);
  const [dueAt, setDueAt] = useState(toLocalInput(activity.dueAt));
  const withDue = WITH_DUE.includes(activity.type) || !!activity.dueAt;
  const update = useResourceMutation<ActivityResponse, ActivityUpdateBody>(
    RESOURCES.dealActivities,
    (body) => ({ path: `/crm/activities/${activity.id}`, method: 'PATCH', body }),
    {
      alsoInvalidate: [RESOURCES.deals, RESOURCES.board],
      onSuccess: () => {
        toast.success('Atividade atualizada.');
        onClose();
      },
      onError: (error) => toast.error(errorMessage(error)),
    },
  );
  const trimmed = content.trim();

  return (
    <Dialog
      open
      onClose={() => {
        if (!update.isPending) onClose();
      }}
      title={`Editar ${DEAL_ACTIVITY_TYPE_LABELS[activity.type].toLowerCase()}`}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={update.isPending}>
            Cancelar
          </Button>
          <Button
            variant="dark"
            icon="lucide:check"
            loading={update.isPending}
            disabled={!trimmed}
            onClick={() =>
              update.mutate({
                content: trimmed,
                ...(withDue ? { dueAt: fromLocalInput(dueAt) } : {}),
              })
            }
          >
            Salvar
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-5">
        <Field label="Descrição" hint={`${content.length}/${MAX_CONTENT}`}>
          <Textarea
            rows={5}
            maxLength={MAX_CONTENT}
            value={content}
            onChange={(event) => setContent(event.target.value)}
          />
        </Field>
        {withDue && (
          <Field label="Prazo" optional hint="Vazio remove o prazo.">
            <Input
              type="datetime-local"
              value={dueAt}
              onChange={(event) => setDueAt(event.target.value)}
            />
          </Field>
        )}
      </div>
    </Dialog>
  );
}

function ActivityItem({
  activity,
  onEdit,
}: {
  activity: ActivityResponse;
  onEdit: (activity: ActivityResponse) => void;
}) {
  const isTask = activity.type === 'TASK';
  const done = !!activity.completedAt;
  const overdue = !done && !!activity.dueAt && new Date(activity.dueAt) < new Date();
  const toggle = useResourceMutation<ActivityResponse, ActivityUpdateBody>(
    RESOURCES.dealActivities,
    (body) => ({ path: `/crm/activities/${activity.id}`, method: 'PATCH', body }),
    {
      alsoInvalidate: [RESOURCES.deals, RESOURCES.board],
      onSuccess: (saved) =>
        toast.success(saved.completedAt ? 'Tarefa concluída.' : 'Tarefa reaberta.'),
      onError: (error) => toast.error(errorMessage(error)),
    },
  );

  return (
    <li className="flex gap-4 py-5 first:pt-0 last:pb-0">
      <span
        className={cn(
          'flex size-10 shrink-0 items-center justify-center rounded-full border',
          done
            ? 'border-emerald-500/20 bg-emerald-50 text-emerald-700'
            : 'border-forest-900/5 bg-forest-100 text-forest-700',
        )}
      >
        <Icon name={done ? 'lucide:check' : TYPE_ICONS[activity.type]} size={18} />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-forest-600">
          <span className="font-semibold tracking-widest text-forest-800 uppercase">
            {DEAL_ACTIVITY_TYPE_LABELS[activity.type]}
          </span>
          <span aria-hidden>·</span>
          <span>{activity.user?.name ?? 'Usuário removido'}</span>
          <span aria-hidden>·</span>
          <time dateTime={activity.createdAt} title={formatDateTime(activity.createdAt)}>
            {formatRelative(activity.createdAt)}
          </time>
        </div>
        <p
          className={cn(
            'text-sm leading-relaxed whitespace-pre-line wrap-break-word text-forest-900',
            done && 'text-forest-600 line-through decoration-forest-400',
          )}
        >
          {activity.content}
        </p>
        {(activity.dueAt || done) && (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            {activity.dueAt && (
              <span
                className={cn(
                  'inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-mono',
                  overdue ? 'bg-warning-50 text-warning-800' : 'bg-forest-100 text-forest-700',
                )}
              >
                <Icon name="lucide:calendar-clock" size={13} />
                {formatDateTime(activity.dueAt)}
                {overdue && <span className="font-sans">· atrasada</span>}
              </span>
            )}
            {done && activity.completedAt && (
              <span className="text-emerald-700">
                Concluída em {formatDateTime(activity.completedAt)}
              </span>
            )}
          </div>
        )}
      </div>
      {activity.canEdit && (
        <div className="flex shrink-0 items-start gap-1">
          {isTask && (
            <Button
              variant={done ? 'ghost' : 'secondary'}
              size="sm"
              icon={done ? 'lucide:undo-2' : 'lucide:check'}
              loading={toggle.isPending}
              onClick={() => toggle.mutate({ completed: !done })}
            >
              {done ? 'Reabrir' : 'Concluir'}
            </Button>
          )}
          <button
            type="button"
            onClick={() => onEdit(activity)}
            aria-label="Editar atividade"
            title="Editar atividade"
            className="flex size-9 items-center justify-center rounded-xl text-forest-500 transition-colors hover:bg-forest-100 hover:text-forest-950"
          >
            <Icon name="lucide:pencil" size={16} />
          </button>
        </div>
      )}
    </li>
  );
}

export function DealActivities({ dealId, canCreate }: { dealId: string; canCreate: boolean }) {
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<ActivityResponse | null>(null);
  const activities = useQuery({
    queryKey: [RESOURCES.dealActivities, dealId, { page }],
    queryFn: ({ signal }) =>
      api<Paginated<ActivityResponse>>(`/crm/deals/${dealId}/activities`, {
        query: { page, pageSize: PAGE_SIZE },
        signal,
      }),
    placeholderData: keepPreviousData,
  });

  return (
    <Card>
      <CardHeader
        title="Atividades"
        description="Ligações, e-mails, reuniões, notas e tarefas, das mais recentes para as antigas."
      />
      {canCreate && <ActivityForm dealId={dealId} />}

      <div className={cn(canCreate && 'mt-6')}>
        {activities.isPending ? (
          <div aria-busy="true" aria-label="Carregando" className="flex flex-col gap-4">
            {Array.from({ length: 3 }, (_, i) => (
              <div key={i} className="flex gap-4">
                <Skeleton className="size-10 rounded-full" />
                <div className="flex flex-1 flex-col gap-2">
                  <Skeleton className="h-3 w-40" />
                  <Skeleton className="h-4 w-full" />
                </div>
              </div>
            ))}
          </div>
        ) : activities.isError ? (
          <EmptyState
            icon="lucide:circle-alert"
            title="Não foi possível carregar as atividades"
            description={errorMessage(activities.error)}
            action={
              <Button
                variant="secondary"
                icon="lucide:refresh-cw"
                onClick={() => activities.refetch()}
              >
                Tentar de novo
              </Button>
            }
          />
        ) : activities.data.data.length === 0 ? (
          <EmptyState
            icon="lucide:message-square"
            title="Nenhuma atividade ainda"
            description="Registre ligações, reuniões e tarefas para acompanhar a negociação."
          />
        ) : (
          <>
            <ul className="divide-y divide-forest-900/5" aria-label="Atividades da negociação">
              {activities.data.data.map((activity) => (
                <ActivityItem key={activity.id} activity={activity} onEdit={setEditing} />
              ))}
            </ul>
            {activities.data.meta.totalPages > 1 && (
              <div className="mt-6 border-t border-forest-900/5 pt-4">
                <Pagination meta={activities.data.meta} onPageChange={setPage} />
              </div>
            )}
          </>
        )}
      </div>

      {editing && (
        <EditActivityDialog key={editing.id} activity={editing} onClose={() => setEditing(null)} />
      )}
    </Card>
  );
}
