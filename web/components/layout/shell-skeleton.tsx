// Esqueleto do shell enquanto GET /api/v1/me responde: mesma geometria do AppShell.
import { Skeleton } from '@/components/ui/skeleton';

export function ShellSkeleton() {
  return (
    <div className="min-h-dvh bg-forest-50" aria-busy="true" aria-label="Carregando">
      <div className="fixed inset-y-0 left-0 hidden w-72 bg-forest-950 lg:block">
        <div className="bg-grid-dark absolute inset-0 opacity-60" />
        <div className="relative flex flex-col gap-3 px-6 pt-7">
          <div className="mb-8 h-6 w-32 rounded-lg bg-white/10" />
          {Array.from({ length: 7 }, (_, i) => (
            <div key={i} className="h-8 rounded-xl bg-white/5" />
          ))}
        </div>
      </div>
      <div className="lg:pl-72">
        <div className="flex h-18 items-center gap-3 border-b border-forest-900/5 px-4 sm:px-6 lg:px-10">
          <Skeleton className="h-11 w-48 rounded-2xl" />
          <div className="ml-auto flex gap-3">
            <Skeleton className="h-11 w-11 rounded-2xl md:w-72" />
            <Skeleton className="size-11 rounded-full" />
            <Skeleton className="size-10 rounded-full" />
          </div>
        </div>
        <div className="mx-auto max-w-7xl px-4 pt-10 sm:px-6 lg:px-10">
          <Skeleton className="h-4 w-32" />
          <Skeleton className="mt-5 h-12 w-2/3 max-w-xl" />
          <div className="mt-10 grid gap-6 md:grid-cols-3">
            {Array.from({ length: 3 }, (_, i) => (
              <Skeleton key={i} className="h-40 rounded-panel" />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
