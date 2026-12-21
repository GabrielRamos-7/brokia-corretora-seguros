'use client';

// Resultado da verificação (PRD, seção 12.3). O link do e-mail passa por
// /api/auth/verify-email, que redireciona para cá com ?status=success ou com ?error=<código>.
import { zodResolver } from '@hookform/resolvers/zod';
import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { emailSchema } from '@brokia/shared';
import { Callout } from '@/components/layout/auth-shell';
import { Button, ButtonLink } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Icon } from '@/components/ui/icon';
import type { IconName } from '@/components/ui/icons';
import { Input } from '@/components/ui/input';
import { toast } from '@/components/ui/toast';
import { VERIFY_EMAIL_CALLBACK, authClient } from '@/lib/auth-client';
import { authErrorMessage } from '@/lib/auth-errors';
import { cn } from '@/lib/cn';

function StateIcon({ icon, tone }: { icon: IconName; tone: 'success' | 'danger' | 'info' }) {
  return (
    <span
      className={cn(
        'flex size-16 items-center justify-center rounded-2xl border',
        tone === 'success' && 'border-emerald-500/20 bg-emerald-50 text-emerald-600',
        tone === 'danger' && 'border-danger-200 bg-danger-50 text-danger-600',
        tone === 'info' && 'border-forest-900/5 bg-forest-50 text-forest-700',
      )}
    >
      <Icon name={icon} size={32} />
    </span>
  );
}

const schema = z.object({ email: emailSchema });

function ResendForm() {
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: { email: '' },
  });
  const [sent, setSent] = useState(false);

  const onSubmit = handleSubmit(async ({ email }) => {
    const { error } = await authClient.sendVerificationEmail({
      email,
      callbackURL: VERIFY_EMAIL_CALLBACK,
    });
    if (error) {
      toast.error(authErrorMessage(error));
      return;
    }
    setSent(true);
  });

  if (sent) {
    return (
      <Callout tone="success" title="Novo link enviado">
        Se o e-mail estiver cadastrado e ainda não confirmado, o link chega em instantes.
      </Callout>
    );
  }
  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
      <Field label="E-mail da conta" error={errors.email?.message}>
        <Input type="email" icon="lucide:mail" autoComplete="email" {...register('email')} />
      </Field>
      <Button type="submit" variant="dark" loading={isSubmitting} iconRight="lucide:send">
        Reenviar link de confirmação
      </Button>
    </form>
  );
}

export function VerifyEmailResult() {
  const searchParams = useSearchParams();
  const status = searchParams.get('status');
  const error = searchParams.get('error');

  if (status === 'success' && !error) {
    return (
      <div className="flex flex-col items-start gap-6">
        <StateIcon icon="solar:check-circle-linear" tone="success" />
        <div className="flex flex-col gap-2">
          <h2 className="font-display text-2xl font-light tracking-tight text-forest-950">
            E-mail confirmado
          </h2>
          <p className="text-sm leading-relaxed text-forest-700">
            Tudo certo! Sua conta está ativa. Entre para começar a usar o Brokia.
          </p>
        </div>
        <ButtonLink
          href="/login?next=/dashboard"
          size="lg"
          iconRight="lucide:arrow-right"
          className="w-full"
        >
          Entrar
        </ButtonLink>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex flex-col gap-6">
        <StateIcon icon="solar:shield-warning-linear" tone="danger" />
        <div className="flex flex-col gap-2">
          <h2 className="font-display text-2xl font-light tracking-tight text-forest-950">
            Não foi possível confirmar
          </h2>
          <p className="text-sm leading-relaxed text-forest-700">
            {authErrorMessage({ code: error.toUpperCase() })} O link de confirmação vale por 24
            horas. Peça um novo abaixo.
          </p>
        </div>
        <ResendForm />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <StateIcon icon="solar:letter-linear" tone="info" />
      <p className="text-sm leading-relaxed text-forest-700">
        Para ativar a conta, abra o e-mail que enviamos e clique no link de confirmação. Se ele não
        chegou, peça outro:
      </p>
      <ResendForm />
    </div>
  );
}
