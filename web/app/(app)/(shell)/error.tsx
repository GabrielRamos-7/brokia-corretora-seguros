'use client';

// Falha inesperada numa tela do shell (ex.: API fora do ar): mensagem e nova tentativa.
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';

export default function ShellError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="rounded-panel border border-forest-900/5 bg-white shadow-card">
      <EmptyState
        icon="lucide:triangle-alert"
        title="Algo deu errado"
        description="Não foi possível carregar esta tela. Verifique sua conexão e tente novamente."
        action={
          <Button variant="dark" icon="lucide:refresh-cw" onClick={reset}>
            Tentar de novo
          </Button>
        }
      />
    </div>
  );
}
