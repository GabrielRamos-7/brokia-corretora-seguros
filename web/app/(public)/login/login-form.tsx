'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { emailSchema } from '@brokia/shared';
import { Callout } from '@/components/layout/auth-shell';
import { PasswordInput } from '@/components/forms/password-input';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { toast } from '@/components/ui/toast';
import { VERIFY_EMAIL_CALLBACK, authClient } from '@/lib/auth-client';
import { authErrorMessage } from '@/lib/auth-errors';
import { safeNextPath } from '@/lib/safe-redirect';

const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1),
  rememberMe: z.boolean(),
});
type LoginValues = z.infer<typeof loginSchema>;

export function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const [formError, setFormError] = useState<string | null>(null);
  const [unverifiedEmail, setUnverifiedEmail] = useState<string | null>(null);
  const [resending, setResending] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '', rememberMe: true },
  });

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    setUnverifiedEmail(null);
    const { error } = await authClient.signIn.email({
      email: values.email,
      password: values.password,
      rememberMe: values.rememberMe,
      // Se o e-mail não estiver verificado, o link reenviado volta para /verify-email (D-74).
      callbackURL: VERIFY_EMAIL_CALLBACK,
    });
    if (error) {
      if (error.code === 'EMAIL_NOT_VERIFIED') {
        setUnverifiedEmail(values.email);
        return;
      }
      setFormError(authErrorMessage(error));
      return;
    }
    // Nova sessão: nada do usuário anterior pode ficar em cache.
    queryClient.clear();
    router.replace(safeNextPath(searchParams.get('next')));
    router.refresh();
  });

  const resend = async () => {
    if (!unverifiedEmail) return;
    setResending(true);
    const { error } = await authClient.sendVerificationEmail({
      email: unverifiedEmail,
      callbackURL: VERIFY_EMAIL_CALLBACK,
    });
    setResending(false);
    if (error) toast.error(authErrorMessage(error));
    else
      toast.success({
        title: 'Link reenviado',
        description: `Confira a caixa de entrada de ${unverifiedEmail}.`,
      });
  };

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5">
      {searchParams.get('reset') === 'success' && (
        <Callout tone="success" title="Senha redefinida">
          Entre com a sua nova senha.
        </Callout>
      )}
      {searchParams.get('invite') === 'accepted' && (
        <Callout tone="success" title="Conta criada">
          Entre para acessar a corretora que convidou você.
        </Callout>
      )}
      {unverifiedEmail && (
        <Callout tone="warning" title="Confirme seu e-mail para entrar">
          <p>
            Enviamos um novo link de confirmação para <strong>{unverifiedEmail}</strong>. Abra o
            e-mail e clique no link; depois, volte aqui.
          </p>
          <button
            type="button"
            onClick={resend}
            disabled={resending}
            className="mt-1 w-fit text-xs font-bold tracking-widest uppercase underline-offset-4 hover:underline disabled:opacity-60"
          >
            {resending ? 'Reenviando…' : 'Reenviar link'}
          </button>
        </Callout>
      )}
      {formError && <Callout tone="danger">{formError}</Callout>}

      <Field label="E-mail" error={errors.email?.message}>
        <Input
          type="email"
          icon="lucide:mail"
          autoComplete="email"
          placeholder="voce@corretora.com.br"
          autoFocus
          {...register('email')}
        />
      </Field>

      <Field
        label="Senha"
        error={errors.password?.message}
        aside={
          <Link
            href="/forgot-password"
            className="text-xs font-semibold text-emerald-700 hover:text-emerald-800"
          >
            Esqueci minha senha
          </Link>
        }
      >
        <PasswordInput
          autoComplete="current-password"
          placeholder="••••••••••"
          {...register('password')}
        />
      </Field>

      <Checkbox label="Manter conectado neste dispositivo" {...register('rememberMe')} />

      <Button
        type="submit"
        size="lg"
        loading={isSubmitting}
        iconRight="lucide:arrow-right"
        className="mt-2 w-full"
      >
        Entrar
      </Button>
    </form>
  );
}
