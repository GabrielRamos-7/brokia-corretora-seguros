import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { AuthShell } from '@/components/layout/auth-shell';
import { ResetPasswordForm } from './reset-password-form';

export const metadata: Metadata = { title: 'Nova senha' };

export default function ResetPasswordPage() {
  return (
    <AuthShell
      eyebrow="Recuperar acesso"
      title="Crie uma nova senha"
      description="Use de 10 a 128 caracteres. Por segurança, as outras sessões abertas serão encerradas."
      footer={
        <Link href="/login" className="font-semibold text-emerald-700 hover:text-emerald-800">
          Voltar para o login
        </Link>
      }
    >
      <Suspense>
        <ResetPasswordForm />
      </Suspense>
    </AuthShell>
  );
}
