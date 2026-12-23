// Área do superadmin (PRD, seções 9.19 e 12.4). O proxy já desvia quem não tem `role === 'admin'`;
// aqui a sessão é VALIDADA na API (GET /api/v1/me), como no shell da corretora. A API continua
// exigindo superadmin em todas as rotas /api/v1/admin/* (defesa em profundidade).
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { Suspense, type ReactNode } from 'react';
import type { MeResponse } from '@brokia/shared';
import { AdminShell } from '@/components/admin/admin-shell';
import { ShellSkeleton } from '@/components/layout/shell-skeleton';
import { ApiError } from '@/lib/api-error';
import { serverApi } from '@/lib/server-api';

export const metadata: Metadata = {
  title: { default: 'Administração', template: '%s · Administração · Brokia' },
  robots: { index: false, follow: false },
};

async function AdminGate({ children }: { children: ReactNode }) {
  let me: MeResponse;
  try {
    me = await serverApi<MeResponse>('/me');
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) redirect('/login?next=/admin');
    throw error;
  }
  if (!me.isSuperadmin) redirect('/dashboard');
  return <AdminShell initialMe={me}>{children}</AdminShell>;
}

export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<ShellSkeleton />}>
      <AdminGate>{children}</AdminGate>
    </Suspense>
  );
}
