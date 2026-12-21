import type { Metadata } from 'next';
import { Suspense } from 'react';
import { AuthShell } from '@/components/layout/auth-shell';
import { VerifyEmailResult } from './verify-email-result';

export const metadata: Metadata = { title: 'Confirmação de e-mail' };

export default function VerifyEmailPage() {
  return (
    <AuthShell eyebrow="Sua conta" title="Confirmação de e-mail">
      <Suspense>
        <VerifyEmailResult />
      </Suspense>
    </AuthShell>
  );
}
