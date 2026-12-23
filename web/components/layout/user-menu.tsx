'use client';

import { useQueryClient } from '@tanstack/react-query';
import { usePathname, useRouter } from 'next/navigation';
import { ROLE_LABELS, type MeResponse } from '@brokia/shared';
import { Badge } from '@/components/ui/badge';
import { Icon } from '@/components/ui/icon';
import { MenuItem, Popover } from '@/components/ui/popover';
import { authClient } from '@/lib/auth-client';
import { initials } from '@/lib/format';

export function useSignOut() {
  const queryClient = useQueryClient();
  return async () => {
    await authClient.signOut();
    queryClient.clear();
    // Navegação completa: nenhum estado da sessão anterior fica na memória da página.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- recarga completa proposital: descarta cache, stream SSE e estado da corretora/sessão anterior.
    window.location.assign('/login');
  };
}

export function Avatar({ name, size = 'md' }: { name: string; size?: 'md' | 'lg' }) {
  return (
    <span
      className={
        size === 'lg'
          ? 'flex size-14 shrink-0 items-center justify-center rounded-2xl bg-forest-950 font-display text-lg text-emerald-400'
          : 'flex size-10 shrink-0 items-center justify-center rounded-full bg-forest-950 text-xs font-semibold tracking-wide text-emerald-400'
      }
      aria-hidden
    >
      {initials(name)}
    </span>
  );
}

export function UserMenu({ me }: { me: MeResponse }) {
  const router = useRouter();
  const pathname = usePathname();
  const signOut = useSignOut();
  const inAdmin = pathname === '/admin' || pathname.startsWith('/admin/');
  return (
    <Popover
      label="Menu da conta"
      trigger={({ triggerProps }) => (
        <button
          type="button"
          {...triggerProps}
          aria-label="Abrir menu da conta"
          className="rounded-full ring-offset-2 ring-offset-forest-50 transition-all hover:ring-2 hover:ring-emerald-500/40 aria-expanded:ring-2 aria-expanded:ring-emerald-500/60"
        >
          <Avatar name={me.user.name} />
        </button>
      )}
    >
      {({ close }) => (
        <div className="w-72 p-2">
          <div className="flex items-center gap-3 border-b border-forest-900/5 px-3 pt-3 pb-4">
            <Avatar name={me.user.name} />
            <div className="flex min-w-0 flex-col gap-1">
              <span className="truncate text-sm font-semibold text-forest-950">{me.user.name}</span>
              <span className="truncate text-xs text-forest-600">{me.user.email}</span>
              <span className="flex flex-wrap gap-1.5">
                {me.role && <Badge tone="emerald">{ROLE_LABELS[me.role]}</Badge>}
                {me.isSuperadmin && <Badge tone="forest">Superadmin</Badge>}
              </span>
            </div>
          </div>
          <div className="flex flex-col gap-0.5 py-2">
            {me.isSuperadmin && !inAdmin && (
              <MenuItem
                onClick={() => {
                  close();
                  router.push('/admin');
                }}
              >
                <Icon name="lucide:shield-check" size={18} className="text-forest-500" />
                Administração
              </MenuItem>
            )}
            {/* Perfil e notificações ficam no shell da corretora (exigem corretora ativa). */}
            {me.brokerage && (
              <>
                <MenuItem
                  onClick={() => {
                    close();
                    router.push('/profile');
                  }}
                >
                  <Icon name="lucide:user" size={18} className="text-forest-500" />
                  Meu perfil
                </MenuItem>
                <MenuItem
                  onClick={() => {
                    close();
                    router.push('/notifications');
                  }}
                >
                  <Icon name="lucide:bell" size={18} className="text-forest-500" />
                  Notificações
                </MenuItem>
              </>
            )}
            {(me.brokerages.length > 1 || (inAdmin && me.brokerages.length > 0)) && (
              <MenuItem
                onClick={() => {
                  close();
                  router.push('/select-brokerage');
                }}
              >
                <Icon name="lucide:building-2" size={18} className="text-forest-500" />
                Trocar de corretora
              </MenuItem>
            )}
          </div>
          <div className="border-t border-forest-900/5 pt-2">
            <MenuItem danger onClick={signOut}>
              <Icon name="lucide:log-out" size={18} />
              Sair
            </MenuItem>
          </div>
        </div>
      )}
    </Popover>
  );
}
