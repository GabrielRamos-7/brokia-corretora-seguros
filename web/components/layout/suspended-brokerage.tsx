'use client';

// Corretora suspensa (PRD, seção 9.3): `permissions` vem vazio e a API recusa as operações.
// Mostra o aviso no lugar do conteúdo e oferece trocar de corretora quando houver outra ativa.
import type { MeResponse } from '@brokia/shared';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { switchBrokerage } from './brokerage-switcher';

export function SuspendedBrokerage({ me }: { me: MeResponse }) {
  const others = me.brokerages.filter((b) => b.id !== me.brokerage?.id && b.status === 'ACTIVE');
  return (
    <section className="relative mx-auto max-w-2xl overflow-hidden rounded-panel border border-forest-900/5 bg-white p-8 text-center shadow-card md:p-12">
      <div
        aria-hidden
        className="pointer-events-none absolute -top-24 left-1/2 size-64 -translate-x-1/2 rounded-full bg-warning-200/50 blur-[80px]"
      />
      <span className="relative mx-auto flex size-16 items-center justify-center rounded-2xl border border-warning-200 bg-warning-50 text-warning-800">
        <Icon name="solar:shield-warning-linear" size={30} />
      </span>
      <h1 className="relative mt-6 font-display text-3xl font-light tracking-tight text-forest-950 md:text-4xl">
        Corretora suspensa
      </h1>
      <p className="relative mx-auto mt-4 max-w-md text-base leading-relaxed text-forest-700">
        O acesso de <strong className="font-semibold text-forest-950">{me.brokerage?.name}</strong>{' '}
        está suspenso no momento. Os dados estão preservados; fale com o administrador da corretora
        ou com o suporte Brokia para reativar.
      </p>
      {others.length > 0 && (
        <div className="relative mt-8 flex flex-col items-center gap-3">
          <p className="text-xs font-semibold tracking-widest text-forest-600 uppercase">
            Continuar em outra corretora
          </p>
          <div className="flex flex-wrap justify-center gap-2">
            {others.map((b) => (
              <Button
                key={b.id}
                variant="secondary"
                size="sm"
                onClick={() => switchBrokerage(b.id)}
              >
                {b.name}
              </Button>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
