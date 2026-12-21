import type { Metadata } from 'next';
import Link from 'next/link';
import { AuthShell } from '@/components/layout/auth-shell';
import { ForgotPasswordForm } from './forgot-password-form';

export const metadata: Metadata = { title: 'Esqueci minha senha' };

export default function ForgotPasswordPage() {
  return (
    <AuthShell
      eyebrow="Recuperar acesso"
      title="Esqueceu a senha?"
      description="Informe o e-mail da sua conta. Se ele estiver cadastrado, enviaremos um link para criar uma nova senha."
      footer={
        <>
          Lembrou?{' '}
          <Link href="/login" className="font-semibold text-emerald-700 hover:text-emerald-800">
            Voltar para o login
          </Link>
        </>
      }
    >
      <ForgotPasswordForm />
    </AuthShell>
  );
}
