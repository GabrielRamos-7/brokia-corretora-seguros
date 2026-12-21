import type { Metadata } from 'next';
import { AuthShell } from '@/components/layout/auth-shell';
import { SignupSuccess } from './signup-success';

export const metadata: Metadata = { title: 'Verifique seu e-mail' };

export default function SignupSuccessPage() {
  return (
    <AuthShell
      eyebrow="Conta criada"
      title={
        <>
          Verifique seu <span className="text-emerald-600">e-mail</span>
        </>
      }
    >
      <SignupSuccess />
    </AuthShell>
  );
}
