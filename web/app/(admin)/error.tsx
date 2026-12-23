'use client';

// Falha ao validar a sessão na área do superadmin (ex.: API fora do ar): tela própria, sem o shell.
import { Button } from '@/components/ui/button';
import { Brand } from '@/components/layout/brand';
import { EmptyState } from '@/components/ui/empty-state';

export default function AdminError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-10 bg-forest-50 px-4">
      <Brand href="/" />
      <div className="w-full max-w-lg rounded-panel border border-forest-900/5 bg-white shadow-card">
        <EmptyState
          icon="lucide:triangle-alert"
          title="Não foi possível abrir a Brokia"
          description="O servidor não respondeu como esperado. Tente novamente em instantes."
          action={
            <Button variant="dark" icon="lucide:refresh-cw" onClick={reset}>
              Tentar de novo
            </Button>
          }
        />
      </div>
    </main>
  );
}
