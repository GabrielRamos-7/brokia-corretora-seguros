// Escolha da corretora ativa (PRD, seção 12.5): sessão sem corretora ativa ou usuário com várias.
// A lista vem de GET /api/v1/me (sessão validada na API, como no shell).
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { Suspense } from 'react';
import type { MeResponse } from '@brokia/shared';
import { AuthShell } from '@/components/layout/auth-shell';
import { Skeleton } from '@/components/ui/skeleton';
import { ApiError } from '@/lib/api-error';
import { serverApi } from '@/lib/server-api';
import { BrokeragePicker } from './brokerage-picker';

export const metadata: Metadata = { title: 'Escolher corretora' };

async function PickerGate() {
  let me: MeResponse;
  try {
    me = await serverApi<MeResponse>('/me');
  } catch (error) {
    if (error instanceof ApiError && error.status === 401)
      redirect('/login?next=/select-brokerage');
    throw error;
  }
  return <BrokeragePicker me={me} />;
}

export default function SelectBrokeragePage() {
  return (
    <AuthShell
      eyebrow="Corretoras"
      title={
        <>
          Onde vamos <span className="text-forest-800">trabalhar hoje?</span>
        </>
      }
      description="Escolha a corretora. Você pode trocar a qualquer momento pelo seletor no topo."
    >
      <Suspense
        fallback={
          <div className="flex flex-col gap-3" aria-busy="true">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-18 rounded-2xl" />
            ))}
          </div>
        }
      >
        <PickerGate />
      </Suspense>
    </AuthShell>
  );
}
