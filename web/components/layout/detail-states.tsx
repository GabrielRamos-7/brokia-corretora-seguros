'use client';

// Estados comuns das telas de detalhe: voltar à lista, carregamento e erro (404 vira
// "não encontrado": registro de outra corretora ou fora da carteira responde 404, seção 13.1).
import Link from 'next/link';
import { ApiError, errorMessage } from '@/lib/api-error';
import { Button, ButtonLink } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Icon } from '@/components/ui/icon';
import { Skeleton, SkeletonText } from '@/components/ui/skeleton';

export function BackLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      className="group/back mb-6 inline-flex items-center gap-2 text-xs font-bold tracking-widest text-forest-700 uppercase transition-colors hover:text-emerald-700"
    >
      <Icon
        name="lucide:arrow-left"
        size={16}
        className="transition-transform group-hover/back:-translate-x-1"
      />
      {children}
    </Link>
  );
}

export function DetailSkeleton() {
  return (
    <div aria-busy="true" aria-label="Carregando" className="flex flex-col gap-8">
      <div className="flex flex-col gap-4">
        <Skeleton className="h-3 w-24" />
        <Skeleton className="h-10 w-2/3 max-w-md" />
        <Skeleton className="h-4 w-1/3 max-w-xs" />
      </div>
      <div className="grid gap-6 lg:grid-cols-[1fr_22rem]">
        <div className="rounded-panel border border-forest-900/5 bg-white p-8 shadow-card">
          <SkeletonText lines={6} />
        </div>
        <Skeleton className="h-64 rounded-panel" />
      </div>
    </div>
  );
}

export function DetailError({
  error,
  backHref,
  backLabel,
  onRetry,
}: {
  error: unknown;
  backHref: string;
  backLabel: string;
  onRetry?: () => void;
}) {
  const notFound = error instanceof ApiError && error.status === 404;
  return (
    <div className="rounded-panel border border-forest-900/5 bg-white shadow-card">
      <EmptyState
        icon={notFound ? 'lucide:search' : 'lucide:triangle-alert'}
        title={notFound ? 'Registro não encontrado' : 'Não foi possível carregar'}
        description={
          notFound
            ? 'Ele pode ter sido excluído ou não estar disponível para o seu acesso.'
            : errorMessage(error)
        }
        action={
          <div className="flex flex-wrap justify-center gap-3">
            {!notFound && onRetry && (
              <Button variant="secondary" icon="lucide:refresh-cw" onClick={onRetry}>
                Tentar de novo
              </Button>
            )}
            <ButtonLink href={backHref} variant="dark" icon="lucide:arrow-left">
              {backLabel}
            </ButtonLink>
          </div>
        }
      />
    </div>
  );
}

/** Fallback das telas de lista (Suspense da query string). */
export function ListSkeleton() {
  return (
    <div aria-busy="true" aria-label="Carregando" className="flex flex-col gap-8">
      <div className="flex flex-col gap-4">
        <Skeleton className="h-3 w-24" />
        <Skeleton className="h-10 w-1/2 max-w-sm" />
      </div>
      <Skeleton className="h-20 rounded-panel" />
      <div className="flex flex-col gap-4 rounded-panel border border-forest-900/5 bg-white p-6 shadow-card">
        {Array.from({ length: 6 }, (_, i) => (
          <Skeleton key={i} className="h-5" />
        ))}
      </div>
    </div>
  );
}

/** Sem permissão para a tela (o menu já esconde; cobre o acesso por link). */
export function NoAccess() {
  return (
    <div className="rounded-panel border border-forest-900/5 bg-white shadow-card">
      <EmptyState
        icon="lucide:lock"
        title="Acesso restrito"
        description="O seu papel nesta corretora não dá acesso a esta tela."
        action={
          <ButtonLink href="/dashboard" variant="dark" icon="lucide:arrow-left">
            Voltar ao dashboard
          </ButtonLink>
        }
      />
    </div>
  );
}
