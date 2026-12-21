import type { Metadata } from 'next';
import { ButtonLink } from '@/components/ui/button';
import { Brand } from '@/components/layout/brand';

export const metadata: Metadata = { title: 'Página não encontrada' };

export default function NotFound() {
  return (
    <main className="relative flex min-h-dvh flex-col items-center justify-center overflow-hidden bg-forest-950 px-6 text-center text-white">
      <div aria-hidden className="bg-grid-dark pointer-events-none absolute inset-0 opacity-60" />
      <div
        aria-hidden
        className="pointer-events-none absolute -top-40 left-1/2 size-144 -translate-x-1/2 rounded-full bg-emerald-500/15 blur-[120px]"
      />
      <div className="relative flex flex-col items-center">
        <Brand dark href="/" />
        <p className="mt-16 font-mono text-sm tracking-widest text-emerald-400">ERRO 404</p>
        <h1 className="mt-4 font-display text-5xl leading-[1.05] font-light tracking-tight md:text-7xl">
          Página <span className="text-forest-300">não encontrada</span>
        </h1>
        <p className="mt-6 max-w-md text-base leading-relaxed text-white/70">
          O endereço pode ter mudado ou o link está incompleto.
        </p>
        <ButtonLink
          href="/dashboard"
          variant="primary"
          size="lg"
          iconRight="lucide:arrow-right"
          className="mt-10"
        >
          Ir para o início
        </ButtonLink>
      </div>
    </main>
  );
}
