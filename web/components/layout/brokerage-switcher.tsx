'use client';

// Seletor da corretora ativa (PRD, seção 12.5). A troca é feita pelo Better Auth
// (organization/set-active), que valida a associação; depois a página recarrega do zero para
// nenhum dado, cache ou stream da corretora anterior sobreviver.
import { useState } from 'react';
import { ROLE_LABELS, type MeResponse } from '@brokia/shared';
import { cn } from '@/lib/cn';
import { Badge } from '@/components/ui/badge';
import { Icon } from '@/components/ui/icon';
import { Popover } from '@/components/ui/popover';
import { toast } from '@/components/ui/toast';
import { authClient } from '@/lib/auth-client';
import { authErrorMessage } from '@/lib/auth-errors';

export async function switchBrokerage(brokerageId: string): Promise<boolean> {
  const { error } = await authClient.organization.setActive({ organizationId: brokerageId });
  if (error) {
    toast.error(authErrorMessage(error));
    return false;
  }
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- recarga completa proposital: descarta cache, stream SSE e estado da corretora/sessão anterior.
  window.location.assign('/dashboard');
  return true;
}

export function BrokerageSwitcher({ me }: { me: MeResponse }) {
  const [pending, setPending] = useState<string | null>(null);
  const active = me.brokerage;
  if (!active) return null;

  const select = async (id: string, close: () => void) => {
    if (id === active.id) return close();
    setPending(id);
    const ok = await switchBrokerage(id);
    if (!ok) setPending(null);
  };

  return (
    <Popover
      label="Trocar de corretora"
      align="start"
      trigger={({ triggerProps }) => (
        <button
          type="button"
          {...triggerProps}
          className="group flex h-11 max-w-64 items-center gap-3 rounded-2xl border border-forest-900/10 bg-white py-1.5 pr-3 pl-1.5 text-left shadow-sm shadow-forest-900/5 transition-all duration-300 hover:border-emerald-500/30 aria-expanded:border-emerald-500/40"
        >
          <span className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-forest-950 text-emerald-400">
            <Icon name="solar:buildings-2-linear" size={18} />
          </span>
          <span className="hidden min-w-0 flex-col sm:flex">
            <span className="truncate text-sm leading-tight font-medium text-forest-950">
              {active.name}
            </span>
            <span className="truncate text-[11px] leading-tight text-forest-600">
              {me.role ? ROLE_LABELS[me.role] : ''}
            </span>
          </span>
          <Icon name="lucide:chevrons-up-down" size={16} className="shrink-0 text-forest-500" />
        </button>
      )}
    >
      {({ close }) => (
        <div className="w-[min(20rem,calc(100vw-2rem))] p-2">
          <p className="px-3 pt-2 pb-3 text-[10px] font-semibold tracking-widest text-forest-600 uppercase">
            Suas corretoras
          </p>
          <ul className="flex flex-col gap-1">
            {me.brokerages.map((b) => {
              const current = b.id === active.id;
              const suspended = b.status === 'SUSPENDED';
              return (
                <li key={b.id}>
                  <button
                    type="button"
                    role="menuitemradio"
                    aria-checked={current}
                    disabled={suspended || pending !== null}
                    onClick={() => select(b.id, close)}
                    className={cn(
                      'flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors disabled:cursor-not-allowed',
                      current ? 'bg-emerald-50' : 'hover:bg-forest-50',
                      suspended && 'opacity-60',
                    )}
                  >
                    <span
                      className={cn(
                        'flex size-8 shrink-0 items-center justify-center rounded-lg font-mono text-xs font-bold',
                        current
                          ? 'bg-emerald-500 text-emerald-950'
                          : 'bg-forest-100 text-forest-800',
                      )}
                    >
                      {b.name.slice(0, 2).toUpperCase()}
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate text-sm font-medium text-forest-950">{b.name}</span>
                      <span className="text-xs text-forest-600">{ROLE_LABELS[b.role]}</span>
                    </span>
                    {suspended ? (
                      <Badge tone="danger">Suspensa</Badge>
                    ) : pending === b.id ? (
                      <Icon
                        name="lucide:loader-circle"
                        size={16}
                        className="animate-spin text-emerald-700"
                      />
                    ) : (
                      current && <Icon name="lucide:check" size={18} className="text-emerald-700" />
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </Popover>
  );
}
