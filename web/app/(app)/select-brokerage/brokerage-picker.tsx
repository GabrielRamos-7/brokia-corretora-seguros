'use client';

import { useState } from 'react';
import { ROLE_LABELS, type MeResponse } from '@brokia/shared';
import { cn } from '@/lib/cn';
import { Badge } from '@/components/ui/badge';
import { Button, ButtonLink } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Callout } from '@/components/layout/auth-shell';
import { switchBrokerage } from '@/components/layout/brokerage-switcher';
import { useSignOut } from '@/components/layout/user-menu';

export function BrokeragePicker({ me }: { me: MeResponse }) {
  const [pending, setPending] = useState<string | null>(null);
  const signOut = useSignOut();

  const choose = async (id: string) => {
    setPending(id);
    if (!(await switchBrokerage(id))) setPending(null);
  };

  if (me.brokerages.length === 0 && me.isSuperadmin) {
    return (
      <div className="flex flex-col gap-6">
        <Callout tone="info" title="Conta da plataforma">
          Sua conta ({me.user.email}) é de superadmin e não participa de corretoras. A gestão da
          plataforma fica na área de administração.
        </Callout>
        <div className="flex flex-col gap-3 sm:flex-row">
          <ButtonLink href="/admin" variant="dark" icon="lucide:shield-check" className="sm:flex-1">
            Ir para a administração
          </ButtonLink>
          <Button variant="ghost" icon="lucide:log-out" onClick={signOut} className="sm:flex-1">
            Sair
          </Button>
        </div>
      </div>
    );
  }

  if (me.brokerages.length === 0) {
    return (
      <div className="flex flex-col gap-6">
        <Callout tone="info" title="Nenhuma corretora vinculada">
          Sua conta ({me.user.email}) ainda não participa de nenhuma corretora. Peça um convite ao
          administrador ou cadastre a sua.
        </Callout>
        <div className="flex flex-col gap-3 sm:flex-row">
          <Button variant="ghost" icon="lucide:log-out" onClick={signOut} className="sm:flex-1">
            Sair
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <ul className="flex flex-col gap-3">
        {me.brokerages.map((b) => {
          const suspended = b.status === 'SUSPENDED';
          const current = b.id === me.brokerage?.id;
          return (
            <li key={b.id}>
              <button
                type="button"
                onClick={() => choose(b.id)}
                disabled={pending !== null}
                className={cn(
                  'group flex w-full items-center gap-4 rounded-2xl border bg-white p-4 text-left transition-all duration-300 disabled:cursor-progress',
                  current
                    ? 'border-emerald-500/40 ring-4 ring-emerald-500/10'
                    : 'border-forest-900/10 hover:-translate-y-0.5 hover:border-emerald-500/30 hover:shadow-lg hover:shadow-forest-900/5',
                )}
              >
                <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-forest-950 font-mono text-sm font-bold text-emerald-400">
                  {b.name.slice(0, 2).toUpperCase()}
                </span>
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="truncate text-base font-medium text-forest-950">{b.name}</span>
                  <span className="text-sm text-forest-600">{ROLE_LABELS[b.role]}</span>
                </span>
                {suspended && <Badge tone="danger">Suspensa</Badge>}
                {current && !suspended && <Badge tone="emerald">Atual</Badge>}
                {pending === b.id ? (
                  <Icon
                    name="lucide:loader-circle"
                    size={20}
                    className="animate-spin text-emerald-700"
                  />
                ) : (
                  <Icon
                    name="lucide:arrow-right"
                    size={20}
                    className="text-forest-500 transition-all duration-300 group-hover:translate-x-1 group-hover:text-emerald-700"
                  />
                )}
              </button>
            </li>
          );
        })}
      </ul>
      {me.isSuperadmin && (
        <ButtonLink
          href="/admin"
          variant="ghost"
          icon="lucide:shield-check"
          className="self-center"
        >
          Ir para a administração
        </ButtonLink>
      )}
      <button
        type="button"
        onClick={signOut}
        className="inline-flex items-center justify-center gap-2 self-center text-sm font-medium text-forest-700 transition-colors hover:text-forest-950"
      >
        <Icon name="lucide:log-out" size={16} />
        Entrar com outra conta
      </button>
    </div>
  );
}
