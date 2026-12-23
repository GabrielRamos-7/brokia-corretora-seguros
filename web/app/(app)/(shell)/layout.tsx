// Telas autenticadas com shell (PRD, seção 12.4): o proxy só confere se há sessão; aqui a sessão é
// VALIDADA na API (GET /api/v1/me). Sem sessão → /login; sem corretora ativa → /select-brokerage
// (o superadmin sem corretora vai para a área da plataforma, /admin).
import { redirect } from 'next/navigation';
import { Suspense, type ReactNode } from 'react';
import type { MeResponse } from '@brokia/shared';
import { AppShell } from '@/components/layout/app-shell';
import { ShellSkeleton } from '@/components/layout/shell-skeleton';
import { ApiError } from '@/lib/api-error';
import { serverApi } from '@/lib/server-api';

async function ShellGate({ children }: { children: ReactNode }) {
  let me: MeResponse;
  try {
    me = await serverApi<MeResponse>('/me');
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) redirect('/login');
    throw error;
  }
  if (!me.brokerage)
    redirect(me.isSuperadmin && me.brokerages.length === 0 ? '/admin' : '/select-brokerage');
  return <AppShell initialMe={me}>{children}</AppShell>;
}

export default function ShellLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<ShellSkeleton />}>
      <ShellGate>{children}</ShellGate>
    </Suspense>
  );
}
