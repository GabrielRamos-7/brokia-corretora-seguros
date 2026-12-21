'use client';

// Perfil (PRD, seção 9.3): nome (PATCH /api/v1/me) e troca de senha (Better Auth
// /api/auth/change-password). O e-mail é a identidade de acesso e não muda por aqui.
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';
import {
  passwordSchema,
  ROLE_LABELS,
  updateMeBodySchema,
  type MeResponse,
  type UpdateMeBody,
  type UserResponse,
} from '@brokia/shared';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { toast } from '@/components/ui/toast';
import { PasswordInput, PasswordMeter } from '@/components/forms/password-input';
import { PageHeader } from '@/components/layout/page-header';
import { Avatar } from '@/components/layout/user-menu';
import { useMeData } from '@/hooks/use-me';
import { api } from '@/lib/api-client';
import { errorMessage } from '@/lib/api-error';
import { authClient } from '@/lib/auth-client';
import { authErrorMessage } from '@/lib/auth-errors';
import { applyFieldErrors } from '@/lib/form-errors';
import { formatDate } from '@/lib/format';
import { queryKeys } from '@/lib/query-client';

function NameForm({ me }: { me: MeResponse }) {
  const queryClient = useQueryClient();
  const {
    register,
    handleSubmit,
    setError,
    reset,
    formState: { errors, isDirty },
  } = useForm<UpdateMeBody>({
    resolver: zodResolver(updateMeBodySchema),
    defaultValues: { name: me.user.name },
  });

  const mutation = useMutation({
    mutationFn: (body: UpdateMeBody) => api<UserResponse>('/me', { method: 'PATCH', body }),
    onSuccess: (user) => {
      queryClient.setQueryData<MeResponse>(queryKeys.me, (prev) => prev && { ...prev, user });
      reset({ name: user.name });
      toast.success('Nome atualizado.');
    },
    onError: (error) => {
      if (!applyFieldErrors(error, setError, ['name'])) toast.error(errorMessage(error));
    },
  });

  return (
    <Card>
      <CardHeader title="Dados pessoais" description="Como seu nome aparece para a equipe." />
      <form
        onSubmit={handleSubmit((v) => mutation.mutate(v))}
        noValidate
        className="flex flex-col gap-5"
      >
        <Field label="Nome completo" error={errors.name?.message}>
          <Input icon="lucide:user" autoComplete="name" {...register('name')} />
        </Field>
        <Field label="E-mail" hint="O e-mail é o seu acesso à Brokia e não pode ser alterado aqui.">
          <Input icon="lucide:mail" value={me.user.email} readOnly disabled />
        </Field>
        <div className="flex justify-end">
          <Button type="submit" variant="dark" loading={mutation.isPending} disabled={!isDirty}>
            Salvar alterações
          </Button>
        </div>
      </form>
    </Card>
  );
}

const passwordFormSchema = z
  .object({
    currentPassword: z.string().min(1, 'Informe a senha atual.'),
    newPassword: passwordSchema,
    confirmPassword: z.string().min(1, 'Repita a nova senha.'),
    revokeOtherSessions: z.boolean(),
  })
  .refine((v) => v.newPassword === v.confirmPassword, {
    path: ['confirmPassword'],
    message: 'As senhas não conferem.',
  })
  .refine((v) => v.newPassword !== v.currentPassword, {
    path: ['newPassword'],
    message: 'A nova senha deve ser diferente da atual.',
  });
type PasswordValues = z.infer<typeof passwordFormSchema>;

function PasswordForm() {
  const {
    register,
    handleSubmit,
    setError,
    reset,
    control,
    formState: { errors, isSubmitting },
  } = useForm<PasswordValues>({
    resolver: zodResolver(passwordFormSchema),
    defaultValues: {
      currentPassword: '',
      newPassword: '',
      confirmPassword: '',
      revokeOtherSessions: true,
    },
  });
  const newPassword = useWatch({ control, name: 'newPassword' });

  const onSubmit = async (values: PasswordValues) => {
    const { error } = await authClient.changePassword({
      currentPassword: values.currentPassword,
      newPassword: values.newPassword,
      revokeOtherSessions: values.revokeOtherSessions,
    });
    if (error) {
      if (error.code === 'INVALID_PASSWORD') {
        setError('currentPassword', { message: authErrorMessage(error) }, { shouldFocus: true });
      } else {
        toast.error(authErrorMessage(error));
      }
      return;
    }
    reset();
    toast.success(
      values.revokeOtherSessions
        ? 'Senha alterada. As outras sessões foram encerradas.'
        : 'Senha alterada.',
    );
  };

  return (
    <Card>
      <CardHeader
        title="Senha"
        description="Use ao menos 10 caracteres. Frases longas são mais seguras e fáceis de lembrar."
      />
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="flex flex-col gap-5">
        <Field label="Senha atual" error={errors.currentPassword?.message}>
          <PasswordInput autoComplete="current-password" {...register('currentPassword')} />
        </Field>
        <div className="grid gap-5 md:grid-cols-2">
          <Field label="Nova senha" error={errors.newPassword?.message}>
            <PasswordInput autoComplete="new-password" {...register('newPassword')} />
          </Field>
          <Field label="Repita a nova senha" error={errors.confirmPassword?.message}>
            <PasswordInput autoComplete="new-password" {...register('confirmPassword')} />
          </Field>
        </div>
        <PasswordMeter value={newPassword} />
        <Checkbox
          label="Encerrar as outras sessões"
          description="Desconecta a sua conta nos demais navegadores e dispositivos."
          {...register('revokeOtherSessions')}
        />
        <div className="flex justify-end">
          <Button type="submit" variant="dark" icon="lucide:key-round" loading={isSubmitting}>
            Alterar senha
          </Button>
        </div>
      </form>
    </Card>
  );
}

function IdentityCard({ me }: { me: MeResponse }) {
  return (
    <aside className="relative overflow-hidden rounded-panel bg-forest-950 p-8 text-white">
      <div aria-hidden className="bg-grid-dark pointer-events-none absolute inset-0 opacity-60" />
      <div
        aria-hidden
        className="pointer-events-none absolute -top-24 -right-16 size-72 rounded-full bg-emerald-500/15 blur-[90px]"
      />
      <div className="relative">
        <Avatar name={me.user.name} size="lg" />
        <h2 className="mt-6 font-display text-2xl font-light tracking-tight break-words">
          {me.user.name}
        </h2>
        <p className="mt-1 text-sm break-all text-white/70">{me.user.email}</p>
        <div className="mt-4 flex flex-wrap gap-2">
          {me.user.emailVerified && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-[10px] font-semibold tracking-widest text-emerald-400 uppercase">
              E-mail confirmado
            </span>
          )}
          {me.isSuperadmin && (
            <span className="inline-flex rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-[10px] font-semibold tracking-widest text-forest-200 uppercase">
              Superadmin
            </span>
          )}
        </div>
        <dl className="mt-8 border-t border-white/10 pt-6">
          <dt className="text-[10px] font-semibold tracking-widest text-forest-300 uppercase">
            Conta criada em
          </dt>
          <dd className="mt-1 font-mono text-sm text-white">{formatDate(me.user.createdAt)}</dd>
        </dl>
      </div>
      {me.brokerages.length > 0 && (
        <div className="relative mt-8 border-t border-white/10 pt-6">
          <p className="text-[10px] font-semibold tracking-widest text-forest-300 uppercase">
            Corretoras
          </p>
          <ul className="mt-4 flex flex-col gap-2">
            {me.brokerages.map((b) => (
              <li
                key={b.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-white/5 bg-white/5 px-4 py-3"
              >
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium text-white">{b.name}</span>
                  <span className="text-xs text-forest-200">{ROLE_LABELS[b.role]}</span>
                </span>
                {b.id === me.brokerage?.id ? (
                  <Badge tone="solid">Ativa</Badge>
                ) : (
                  b.status === 'SUSPENDED' && <Badge tone="danger">Suspensa</Badge>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </aside>
  );
}

export function ProfileView() {
  const me = useMeData();
  return (
    <div className="animate-rise">
      <PageHeader
        eyebrow="Conta"
        title={
          <>
            Meu <span className="text-forest-800">perfil</span>
          </>
        }
        description="Seus dados de acesso à Brokia."
      />
      <div className="grid items-start gap-6 lg:grid-cols-[22rem_1fr]">
        <IdentityCard me={me} />
        <div className="flex flex-col gap-6">
          <NameForm me={me} />
          <PasswordForm />
        </div>
      </div>
    </div>
  );
}
