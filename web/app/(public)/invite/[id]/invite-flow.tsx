'use client';

// Aceite de convite (PRD, seções 8.2 e 12.3; jornada J2): conta nova (POST .../accept) ou conta
// existente (POST .../accept-existing, com sessão). As regras e o status do convite vêm da API.
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useParams, useRouter } from 'next/navigation';
import { useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';
import { acceptInvitationBodySchema, type InvitationPublicResponse } from '@brokia/shared';
import { Callout } from '@/components/layout/auth-shell';
import { PasswordInput, PasswordMeter } from '@/components/forms/password-input';
import { Badge } from '@/components/ui/badge';
import { Button, ButtonLink } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Icon } from '@/components/ui/icon';
import { Input } from '@/components/ui/input';
import { Skeleton, SkeletonText } from '@/components/ui/skeleton';
import { toast } from '@/components/ui/toast';
import { api } from '@/lib/api-client';
import { ApiError, errorMessage } from '@/lib/api-error';
import { authClient } from '@/lib/auth-client';
import { applyFieldErrors } from '@/lib/form-errors';
import { formatDate } from '@/lib/format';
import { queryKeys } from '@/lib/query-client';

const formSchema = acceptInvitationBodySchema
  .extend({ confirmPassword: z.string().min(1) })
  .refine((v) => v.password === v.confirmPassword, {
    path: ['confirmPassword'],
    message: 'As senhas não conferem.',
  });
type FormValues = z.infer<typeof formSchema>;

function InviteCard({ invite }: { invite: InvitationPublicResponse }) {
  return (
    <div className="relative overflow-hidden rounded-tile bg-forest-950 p-6 text-white">
      <div aria-hidden className="bg-grid-dark pointer-events-none absolute inset-0" />
      <div
        aria-hidden
        className="pointer-events-none absolute -top-20 -right-10 size-56 rounded-full bg-emerald-500/20 blur-[80px]"
      />
      <div className="relative flex flex-col gap-5">
        <div className="flex items-start justify-between gap-4">
          <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl border border-emerald-500/30 bg-linear-to-br from-emerald-500/20 to-emerald-900/20 text-emerald-400">
            <Icon name="solar:buildings-2-linear" size={26} />
          </span>
          <span className="rounded-md border border-emerald-500/20 bg-emerald-500/5 px-2 py-0.5 text-xs font-medium tracking-widest text-emerald-400 uppercase">
            {invite.roleLabel}
          </span>
        </div>
        <div className="flex flex-col gap-1">
          <span className="text-[10px] font-medium tracking-widest text-emerald-200 uppercase">
            Corretora
          </span>
          <span className="font-display text-2xl leading-tight font-light tracking-tight">
            {invite.brokerageName}
          </span>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4 text-xs">
          <span className="font-mono text-forest-300">{invite.email}</span>
          <span className="text-forest-300">Válido até {formatDate(invite.expiresAt)}</span>
        </div>
      </div>
    </div>
  );
}

function NewAccountForm({ id, onExists }: { id: string; onExists: () => void }) {
  const router = useRouter();
  const {
    register,
    handleSubmit,
    setError,
    control,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: { name: '', password: '', confirmPassword: '' },
  });
  const password = useWatch({ control, name: 'password' }) ?? '';

  const onSubmit = handleSubmit(async ({ name, password }) => {
    try {
      await api(`/invitations/${id}/accept`, { method: 'POST', body: { name, password } });
      router.replace(`/login?invite=accepted&next=${encodeURIComponent('/dashboard')}`);
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) {
        toast.info(error.message);
        onExists();
        return;
      }
      if (!applyFieldErrors(error, setError, ['name', 'password']))
        toast.error(errorMessage(error));
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5">
      <p className="text-sm leading-relaxed text-forest-700">
        Crie sua conta para entrar na corretora. O e-mail é o do convite.
      </p>
      <Field label="Seu nome" error={errors.name?.message}>
        <Input icon="lucide:user" autoComplete="name" autoFocus {...register('name')} />
      </Field>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Senha" error={errors.password?.message}>
          <PasswordInput autoComplete="new-password" {...register('password')} />
        </Field>
        <Field label="Confirme a senha" error={errors.confirmPassword?.message}>
          <PasswordInput autoComplete="new-password" {...register('confirmPassword')} />
        </Field>
      </div>
      <PasswordMeter value={password} />
      <Button
        type="submit"
        size="lg"
        loading={isSubmitting}
        iconRight="lucide:arrow-right"
        className="mt-2 w-full"
      >
        Criar conta e aceitar
      </Button>
    </form>
  );
}

function ExistingAccount({ id }: { id: string }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const session = authClient.useSession();
  const next = `/invite/${id}`;

  const accept = useMutation({
    mutationFn: () =>
      api<{ brokerageId: string }>(`/invitations/${id}/accept-existing`, { method: 'POST' }),
    onSuccess: () => {
      // A corretora ativa da sessão mudou: descarta tudo o que estava em cache.
      queryClient.clear();
      toast.success('Convite aceito. Bem-vindo à corretora!');
      router.replace('/dashboard');
      router.refresh();
    },
  });

  if (session.isPending) return <Skeleton className="h-12" />;

  if (!session.data) {
    return (
      <div className="flex flex-col gap-5">
        <Callout tone="info" title="Este e-mail já tem conta no Brokia">
          Entre com ela para aceitar o convite; você volta para esta página em seguida.
        </Callout>
        <ButtonLink
          href={`/login?next=${encodeURIComponent(next)}`}
          size="lg"
          iconRight="lucide:arrow-right"
          className="w-full"
        >
          Entrar para aceitar
        </ButtonLink>
      </div>
    );
  }

  const mismatch = accept.error instanceof ApiError && accept.error.status === 403;
  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center gap-3 rounded-2xl border border-forest-900/5 bg-forest-50 p-4">
        <Icon name="lucide:user" size={18} className="text-forest-600" />
        <span className="text-sm text-forest-700">
          Conectado como <strong className="text-forest-950">{session.data.user.email}</strong>
        </span>
      </div>
      {accept.error && (
        <Callout tone="danger">
          {mismatch
            ? 'Este convite foi enviado para outro e-mail. Saia e entre com a conta convidada.'
            : errorMessage(accept.error)}
        </Callout>
      )}
      <Button
        size="lg"
        loading={accept.isPending}
        onClick={() => accept.mutate()}
        iconRight="lucide:check"
        className="w-full"
      >
        Aceitar convite
      </Button>
      {mismatch && (
        <Button
          variant="ghost"
          icon="lucide:log-out"
          onClick={async () => {
            await authClient.signOut();
            queryClient.clear();
            router.replace(`/login?next=${encodeURIComponent(next)}`);
          }}
        >
          Sair e entrar com outra conta
        </Button>
      )}
    </div>
  );
}

export function InviteFlow() {
  const { id } = useParams<{ id: string }>();
  const queryClient = useQueryClient();
  const invite = useQuery({
    queryKey: queryKeys.invitationPublic(id),
    queryFn: () => api<InvitationPublicResponse>(`/invitations/${id}/public`),
  });

  if (invite.isPending) {
    return (
      <div className="flex flex-col gap-6">
        <Skeleton className="h-44 rounded-tile" />
        <SkeletonText lines={3} />
      </div>
    );
  }

  if (invite.error) {
    const status = invite.error instanceof ApiError ? invite.error.status : 0;
    const gone = status === 410;
    const notFound = status === 404 || status === 400;
    return (
      <div className="flex flex-col items-start gap-6">
        <span className="flex size-16 items-center justify-center rounded-2xl border border-danger-200 bg-danger-50 text-danger-600">
          <Icon name="solar:shield-warning-linear" size={32} />
        </span>
        <div className="flex flex-col gap-2">
          <h2 className="font-display text-2xl font-light tracking-tight text-forest-950">
            {gone
              ? 'Convite indisponível'
              : notFound
                ? 'Convite não encontrado'
                : 'Algo deu errado'}
          </h2>
          <p className="text-sm leading-relaxed text-forest-700">
            {gone
              ? 'Este convite expirou ou já foi utilizado. Peça a quem convidou você para enviar um novo.'
              : notFound
                ? 'Confira se o link está completo. Se o problema continuar, peça um novo convite.'
                : errorMessage(invite.error)}
          </p>
        </div>
        <ButtonLink href="/login" variant="dark" iconRight="lucide:arrow-right">
          Ir para o login
        </ButtonLink>
      </div>
    );
  }

  const data = invite.data;
  return (
    <div className="flex flex-col gap-8">
      <InviteCard invite={data} />
      {data.hasAccount ? (
        <ExistingAccount id={id} />
      ) : (
        <NewAccountForm
          id={id}
          onExists={() =>
            queryClient.setQueryData<InvitationPublicResponse>(queryKeys.invitationPublic(id), {
              ...data,
              hasAccount: true,
            })
          }
        />
      )}
      <p className="flex items-center gap-2 text-xs text-forest-600">
        <Badge tone="forest">Seguro</Badge>
        Os dados da corretora só ficam visíveis depois do aceite.
      </p>
    </div>
  );
}
