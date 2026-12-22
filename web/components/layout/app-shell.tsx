'use client';

// Estrutura das telas autenticadas (PRD, seção 12.5): barra lateral fixa (recolhível, ≥ 1024 px)
// ou gaveta (< 1024 px), barra superior e conteúdo. Semeia o cache de `me` com a resposta do SSR.
import { usePathname } from 'next/navigation';
import { useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import type { MeResponse } from '@brokia/shared';
import { cn } from '@/lib/cn';
import { Drawer } from '@/components/ui/dialog';
import { useMe } from '@/hooks/use-me';
import { SIDEBAR_COLLAPSED_KEY } from '@/lib/storage-keys';
import { Sidebar } from './sidebar';
import { SuspendedBrokerage } from './suspended-brokerage';
import { Topbar } from './topbar';

// Preferência de barra recolhida: lida do localStorage sem descompasso de hidratação.
const collapsedListeners = new Set<() => void>();
const collapsedStore = {
  subscribe(listener: () => void) {
    collapsedListeners.add(listener);
    return () => collapsedListeners.delete(listener);
  },
  get: () => window.localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === '1',
  set(value: boolean) {
    window.localStorage.setItem(SIDEBAR_COLLAPSED_KEY, value ? '1' : '0');
    collapsedListeners.forEach((l) => l());
  },
};

export function AppShell({ initialMe, children }: { initialMe: MeResponse; children: ReactNode }) {
  const { data } = useMe(initialMe);
  const me = data ?? initialMe;
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const collapsed = useSyncExternalStore(collapsedStore.subscribe, collapsedStore.get, () => false);

  // Fecha a gaveta se a tela crescer para o layout de desktop.
  useEffect(() => {
    const media = window.matchMedia('(min-width: 1024px)');
    const onChange = () => media.matches && setMenuOpen(false);
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, []);

  const suspended = me.brokerage?.status === 'SUSPENDED';
  const allowedWhileSuspended = pathname === '/profile' || pathname === '/notifications';
  // O quadro do CRM usa toda a largura disponível (mais colunas à vista); as demais telas ficam
  // limitadas a max-w-7xl.
  const wide = pathname === '/crm';

  return (
    <div className="min-h-dvh bg-forest-50">
      <a
        href="#conteudo"
        className="sr-only z-50 rounded-xl bg-forest-950 px-4 py-2 text-sm text-white focus:not-sr-only focus:fixed focus:top-4 focus:left-4"
      >
        Pular para o conteúdo
      </a>

      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-40 hidden transition-[width] duration-500 ease-spectra lg:block',
          collapsed ? 'w-22' : 'w-72',
        )}
      >
        <Sidebar
          me={me}
          collapsed={collapsed}
          onToggleCollapse={() => collapsedStore.set(!collapsed)}
        />
      </aside>

      <Drawer
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        title="Menu principal"
        side="left"
        bare
      >
        <Sidebar
          me={me}
          onNavigate={() => setMenuOpen(false)}
          className="shadow-2xl shadow-forest-950/40"
        />
      </Drawer>

      <div
        className={cn(
          'flex min-h-dvh flex-col transition-[padding] duration-500 ease-spectra',
          collapsed ? 'lg:pl-22' : 'lg:pl-72',
        )}
      >
        <Topbar me={me} onOpenMenu={() => setMenuOpen(true)} />
        <main id="conteudo" className="flex-1 px-4 pt-8 pb-16 sm:px-6 lg:px-10 lg:pt-10">
          <div className={cn('mx-auto w-full min-w-0', !wide && 'max-w-7xl')}>
            {suspended && !allowedWhileSuspended ? <SuspendedBrokerage me={me} /> : children}
          </div>
        </main>
      </div>
    </div>
  );
}
