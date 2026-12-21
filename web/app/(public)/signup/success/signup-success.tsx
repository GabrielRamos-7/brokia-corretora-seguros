'use client';

import { useState, useSyncExternalStore } from 'react';
import { Button, ButtonLink } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { toast } from '@/components/ui/toast';
import { VERIFY_EMAIL_CALLBACK, authClient } from '@/lib/auth-client';
import { authErrorMessage } from '@/lib/auth-errors';
import { SIGNUP_EMAIL_KEY } from '@/lib/storage-keys';

const STEPS = [
  'Abra o e-mail que acabamos de enviar.',
  'Clique em “Confirmar e-mail” (o link vale por 24 horas).',
  'Entre com o e-mail e a senha que você cadastrou.',
];

/** E-mail do cadastro, lido do sessionStorage só no navegador. */
function useSignupEmail(): string | null {
  return useSyncExternalStore(
    () => () => {},
    () => sessionStorage.getItem(SIGNUP_EMAIL_KEY),
    () => null,
  );
}

export function SignupSuccess() {
  const email = useSignupEmail();
  const [sending, setSending] = useState(false);

  const resend = async () => {
    if (!email) return;
    setSending(true);
    const { error } = await authClient.sendVerificationEmail({
      email,
      callbackURL: VERIFY_EMAIL_CALLBACK,
    });
    setSending(false);
    if (error) toast.error(authErrorMessage(error));
    else
      toast.success({
        title: 'Link reenviado',
        description: `Confira a caixa de entrada de ${email}.`,
      });
  };

  return (
    <div className="flex flex-col gap-8">
      <div className="relative flex items-center gap-5 overflow-hidden rounded-tile bg-forest-950 p-6 text-white">
        <div
          aria-hidden
          className="pointer-events-none absolute -top-24 -right-16 size-64 rounded-full bg-emerald-500/20 blur-[80px]"
        />
        <span className="relative flex size-14 shrink-0 items-center justify-center rounded-2xl border border-emerald-500/30 bg-linear-to-br from-emerald-500/20 to-emerald-900/20 text-emerald-400">
          <Icon name="solar:letter-opened-linear" size={28} />
        </span>
        <div className="relative flex min-w-0 flex-col gap-1">
          <span className="text-[10px] font-medium tracking-widest text-emerald-200 uppercase">
            Link de confirmação enviado
          </span>
          <span className="truncate font-display text-lg font-light tracking-tight">
            {email ?? 'para o e-mail cadastrado'}
          </span>
        </div>
      </div>

      <ol className="flex flex-col gap-4">
        {STEPS.map((text) => (
          <li key={text} className="flex items-start gap-4">
            <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
              <Icon name="lucide:check" size={12} />
            </span>
            <span className="text-sm leading-relaxed text-forest-700">{text}</span>
          </li>
        ))}
      </ol>

      <div className="flex flex-col gap-3 sm:flex-row">
        <ButtonLink
          href="/login"
          variant="dark"
          iconRight="solar:arrow-right-linear"
          className="flex-1"
        >
          Ir para o login
        </ButtonLink>
        {email && (
          <Button
            variant="ghost"
            loading={sending}
            onClick={resend}
            icon="lucide:refresh-cw"
            className="flex-1"
          >
            Reenviar e-mail
          </Button>
        )}
      </div>
      <p className="text-xs leading-relaxed text-forest-600">
        Não encontrou? Procure na caixa de spam ou promoções. O remetente é o Brokia.
      </p>
    </div>
  );
}
