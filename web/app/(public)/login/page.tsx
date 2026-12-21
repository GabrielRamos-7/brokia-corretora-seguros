import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { AuthShell } from '@/components/layout/auth-shell';
import { LoginForm } from './login-form';

export const metadata: Metadata = { title: 'Entrar' };

export default function LoginPage() {
  return (
    <AuthShell
      eyebrow="Acesso"
      title={
        <>
          Bem-vindo <span className="text-forest-800">de volta</span>
        </>
      }
      description="Entre com o e-mail e a senha da sua conta Brokia."
      footer={
        <>
          Ainda não tem conta?{' '}
          <Link href="/signup" className="font-semibold text-emerald-700 hover:text-emerald-800">
            Cadastre sua corretora
          </Link>
        </>
      }
    >
      <Suspense>
        <LoginForm />
      </Suspense>
    </AuthShell>
  );
}
