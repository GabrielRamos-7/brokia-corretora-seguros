'use client';

// Estrutura da área do superadmin (PRD, seções 9.19 e 12.4): a mesma barra lateral forest-950
// do app, com o menu da plataforma, e uma barra superior própria (sem seletor de corretora,
// busca ou sino, que são do tenant). Gaveta abaixo de 1024 px, como no AppShell.
import { useEffect, useState, type ReactNode } from 'react';
import type { MeResponse } from '@brokia/shared';
import { Drawer } from '@/components/ui/dialog';
import { Icon } from '@/components/ui/icon';
import { ButtonLink } from '@/components/ui/button';
import { Sidebar } from '@/components/layout/sidebar';
import { UserMenu } from '@/components/layout/user-menu';
import { useMe } from '@/hooks/use-me';
import { ADMIN_NAV } from './admin-nav';

export function AdminShell({
  initialMe,
  children,
}: {
  initialMe: MeResponse;
  children: ReactNode;
}) {
  const { data } = useMe(initialMe);
  const me = data ?? initialMe;
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    const media = window.matchMedia('(min-width: 1024px)');
    const onChange = () => media.matches && setMenuOpen(false);
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, []);

  const sidebar = (extra?: { onNavigate?: () => void; className?: string }) => (
    <Sidebar
      me={me}
      groups={ADMIN_NAV}
      homeHref="/admin"
      navLabel="Menu da plataforma"
      {...extra}
    />
  );

  return (
    <div className="min-h-dvh bg-forest-50">
      <a
        href="#conteudo"
        className="sr-only z-50 rounded-xl bg-forest-950 px-4 py-2 text-sm text-white focus:not-sr-only focus:fixed focus:top-4 focus:left-4"
      >
        Pular para o conteúdo
      </a>

      <aside className="fixed inset-y-0 left-0 z-40 hidden w-72 lg:block">{sidebar()}</aside>

      <Drawer
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        title="Menu da plataforma"
        side="left"
        bare
      >
        {sidebar({
          onNavigate: () => setMenuOpen(false),
          className: 'shadow-2xl shadow-forest-950/40',
        })}
      </Drawer>

      <div className="flex min-h-dvh flex-col lg:pl-72">
        <header className="sticky top-0 z-30 border-b border-forest-900/5 bg-forest-50/80 backdrop-blur-xl">
          <div className="flex h-18 items-center gap-3 px-4 sm:px-6 lg:px-10">
            <button
              type="button"
              onClick={() => setMenuOpen(true)}
              aria-label="Abrir menu"
              className="flex size-11 shrink-0 items-center justify-center rounded-2xl border border-forest-900/10 bg-white text-forest-800 shadow-sm shadow-forest-900/5 lg:hidden"
            >
              <Icon name="lucide:menu" size={20} />
            </button>
            <span className="inline-flex items-center gap-2 rounded-full border border-forest-900/10 bg-white px-3 py-1.5 shadow-sm shadow-forest-900/5">
              <span className="size-1.5 animate-pulse rounded-full bg-emerald-500" />
              <span className="text-[10px] font-semibold tracking-widest text-forest-800 uppercase">
                Plataforma
              </span>
            </span>
            <div className="ml-auto flex items-center gap-2 sm:gap-3">
              {me.brokerages.length > 0 && (
                <ButtonLink
                  href={me.brokerage ? '/dashboard' : '/select-brokerage'}
                  variant="ghost"
                  size="sm"
                  icon="lucide:arrow-left"
                  className="hidden sm:inline-flex"
                >
                  Voltar à corretora
                </ButtonLink>
              )}
              <span aria-hidden className="mx-1 hidden h-6 w-px bg-forest-900/10 sm:block" />
              <UserMenu me={me} />
            </div>
          </div>
        </header>
        <main id="conteudo" className="flex-1 px-4 pt-8 pb-16 sm:px-6 lg:px-10 lg:pt-10">
          <div className="mx-auto w-full max-w-7xl min-w-0">{children}</div>
        </main>
      </div>
    </div>
  );
}
