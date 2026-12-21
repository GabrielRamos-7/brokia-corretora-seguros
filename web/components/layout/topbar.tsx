'use client';

// Barra superior (PRD, seção 12.5): menu (celular), seletor de corretora, busca, sino de
// notificações e menu do usuário. Fundo forest-50 translúcido com desfoque, fixa no topo.
import type { MeResponse } from '@brokia/shared';
import { Icon } from '@/components/ui/icon';
import { BrokerageSwitcher } from './brokerage-switcher';
import { NotificationBell } from './notification-bell';
import { QuickSearch } from './quick-search';
import { UserMenu } from './user-menu';

export function Topbar({ me, onOpenMenu }: { me: MeResponse; onOpenMenu: () => void }) {
  return (
    <header className="sticky top-0 z-30 border-b border-forest-900/5 bg-forest-50/80 backdrop-blur-xl">
      <div className="flex h-18 items-center gap-3 px-4 sm:px-6 lg:px-10">
        <button
          type="button"
          onClick={onOpenMenu}
          aria-label="Abrir menu"
          className="flex size-11 shrink-0 items-center justify-center rounded-2xl border border-forest-900/10 bg-white text-forest-800 shadow-sm shadow-forest-900/5 lg:hidden"
        >
          <Icon name="lucide:menu" size={20} />
        </button>
        <BrokerageSwitcher me={me} />
        <div className="ml-auto flex items-center gap-2 sm:gap-3">
          <QuickSearch />
          {me.brokerage && <NotificationBell brokerageId={me.brokerage.id} />}
          <span aria-hidden className="mx-1 hidden h-6 w-px bg-forest-900/10 sm:block" />
          <UserMenu me={me} />
        </div>
      </div>
    </header>
  );
}
