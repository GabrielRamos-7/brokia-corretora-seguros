'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { emailSchema } from '@brokia/shared';
import { Callout } from '@/components/layout/auth-shell';
import { Button, ButtonLink } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Icon } from '@/components/ui/icon';
import { Input } from '@/components/ui/input';
import { authClient } from '@/lib/auth-client';
import { authErrorMessage } from '@/lib/auth-errors';

const schema = z.object({ email: emailSchema });
type Values = z.infer<typeof schema>;

export function ForgotPasswordForm() {
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { email: '' } });

  const onSubmit = handleSubmit(async ({ email }) => {
    setFormError(null);
    const { error } = await authClient.requestPasswordReset({
      email,
      redirectTo: '/reset-password',
    });
    if (error) {
      setFormError(authErrorMessage(error));
      return;
    }
    setSentTo(email);
  });

  if (sentTo) {
    return (
      <div className="flex flex-col items-start gap-6">
        <span className="flex size-14 items-center justify-center rounded-2xl border border-emerald-500/20 bg-emerald-50 text-emerald-600">
          <Icon name="solar:letter-opened-linear" size={28} />
        </span>
        <p className="text-sm leading-relaxed text-forest-700">
          Se <strong className="text-forest-950">{sentTo}</strong> estiver cadastrado, você receberá
          em instantes um link para redefinir a senha. O link vale por 1 hora e só pode ser usado
          uma vez.
        </p>
        <p className="text-xs leading-relaxed text-forest-600">
          Não chegou? Confira a caixa de spam ou tente de novo em alguns minutos.
        </p>
        <div className="flex w-full flex-col gap-3 sm:flex-row">
          <ButtonLink href="/login" variant="dark" className="flex-1">
            Voltar para o login
          </ButtonLink>
          <Button variant="ghost" onClick={() => setSentTo(null)} className="flex-1">
            Usar outro e-mail
          </Button>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5">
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
      <Button
        type="submit"
        size="lg"
        loading={isSubmitting}
        iconRight="lucide:send"
        className="w-full"
      >
        Enviar link
      </Button>
    </form>
  );
}
