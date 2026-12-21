'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';
import { passwordSchema } from '@brokia/shared';
import { Callout } from '@/components/layout/auth-shell';
import { PasswordInput, PasswordMeter } from '@/components/forms/password-input';
import { Button, ButtonLink } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { authClient } from '@/lib/auth-client';
import { authErrorMessage } from '@/lib/auth-errors';

const schema = z
  .object({ newPassword: passwordSchema, confirmPassword: z.string().min(1) })
  .refine((v) => v.newPassword === v.confirmPassword, {
    path: ['confirmPassword'],
    message: 'As senhas não conferem.',
  });
type Values = z.infer<typeof schema>;

export function ResetPasswordForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get('token');
  const linkError = searchParams.get('error');
  const [formError, setFormError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    control,
    formState: { errors, isSubmitting },
  } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { newPassword: '', confirmPassword: '' },
  });
  const newPassword = useWatch({ control, name: 'newPassword' });

  // O Better Auth redireciona para cá com ?error=INVALID_TOKEN quando o link não vale mais.
  if (!token || linkError) {
    return (
      <div className="flex flex-col gap-6">
        <Callout tone="danger" title="Link inválido ou expirado">
          O link de redefinição vale por 1 hora e só pode ser usado uma vez. Peça um novo para
          continuar.
        </Callout>
        <ButtonLink
          href="/forgot-password"
          size="lg"
          iconRight="lucide:arrow-right"
          className="w-full"
        >
          Pedir novo link
        </ButtonLink>
      </div>
    );
  }

  const onSubmit = handleSubmit(async ({ newPassword }) => {
    setFormError(null);
    const { error } = await authClient.resetPassword({ newPassword, token });
    if (error) {
      setFormError(authErrorMessage(error));
      return;
    }
    router.replace('/login?reset=success');
  });

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5">
      {formError && (
        <Callout tone="danger">
          {formError}{' '}
          <Link href="/forgot-password" className="font-semibold underline underline-offset-4">
            Pedir novo link
          </Link>
        </Callout>
      )}
      <Field label="Nova senha" error={errors.newPassword?.message}>
        <PasswordInput autoComplete="new-password" autoFocus {...register('newPassword')} />
      </Field>
      <PasswordMeter value={newPassword} />
      <Field label="Confirme a nova senha" error={errors.confirmPassword?.message}>
        <PasswordInput autoComplete="new-password" {...register('confirmPassword')} />
      </Field>
      <Button
        type="submit"
        size="lg"
        loading={isSubmitting}
        iconRight="lucide:check"
        className="mt-2 w-full"
      >
        Salvar nova senha
      </Button>
    </form>
  );
}
