import type { Metadata } from 'next';
import Link from 'next/link';
import { AuthShell } from '@/components/layout/auth-shell';
import { SignupWizard } from './signup-wizard';

export const metadata: Metadata = { title: 'Criar conta' };

export default function SignupPage() {
  return (
    <AuthShell
      width="lg"
      eyebrow="Cadastro gratuito"
      title={
        <>
          Cadastre sua corretora <span className="text-emerald-600">em 3 passos</span>
        </>
      }
      description="Sem cartão de crédito. Você cria a sua conta de acesso e a corretora ao mesmo tempo."
      footer={
        <>
          Já tem conta?{' '}
          <Link href="/login" className="font-semibold text-emerald-700 hover:text-emerald-800">
            Entrar
          </Link>
        </>
      }
    >
      <SignupWizard />
    </AuthShell>
  );
}
