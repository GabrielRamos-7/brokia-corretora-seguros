// Moldura das páginas públicas de autenticação. À esquerda (≥ 1024 px), a faixa escura do DS:
// forest-950, linhas de grade white/5, brilho emerald no topo, pílula de vidro e cartões de vidro
// escuro. À direita, o chão claro forest-50 com o painel branco elevado (rounded-card).
import Link from 'next/link';
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { Icon } from '@/components/ui/icon';
import type { IconName } from '@/components/ui/icons';
import { Brand } from './brand';

const HIGHLIGHTS: Array<{ icon: IconName; title: string; text: string }> = [
  {
    icon: 'solar:shield-check-linear',
    title: 'Carteira organizada',
    text: 'Clientes, propostas e apólices em um só cadastro.',
  },
  {
    icon: 'solar:wallet-money-linear',
    title: 'Comissões sem planilha',
    text: 'Gerada a cada parcela paga, com repasses rastreáveis.',
  },
  {
    icon: 'solar:magic-stick-3-linear',
    title: 'IA que lê por você',
    text: 'Resumos e respostas sobre a sua própria base.',
  },
];

function DarkBackdrop() {
  return (
    <>
      <div aria-hidden className="bg-grid-dark pointer-events-none absolute inset-0" />
      <div
        aria-hidden
        className="pointer-events-none absolute -top-40 left-1/2 size-144 -translate-x-1/2 rounded-full bg-emerald-500/10 blur-[100px]"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute -bottom-48 -left-24 size-128 rounded-full bg-emerald-900/20 blur-[120px]"
      />
    </>
  );
}

function AsidePanel() {
  return (
    <aside className="relative hidden overflow-hidden bg-forest-950 lg:flex lg:flex-col lg:justify-between lg:p-12 xl:p-16">
      <DarkBackdrop />
      <Brand dark className="relative" />

      <div className="relative flex flex-col gap-10">
        <div className="flex flex-col gap-6">
          <span className="inline-flex w-fit items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1.5 backdrop-blur-sm">
            <span className="size-1.5 animate-pulse rounded-full bg-emerald-400" />
            <span className="text-[10px] font-medium tracking-widest text-emerald-200 uppercase">
              Gestão para corretoras de seguros
            </span>
          </span>
          <h2 className="font-display text-5xl leading-[0.95] font-light tracking-tighter text-white xl:text-6xl">
            Sua carteira inteira,{' '}
            <span className="font-normal text-emerald-400">em um só lugar.</span>
          </h2>
          <p className="max-w-md text-base leading-relaxed text-forest-300">
            Do cadastro do cliente ao repasse do produtor: o Brokia acompanha cada etapa e avisa
            você antes que uma renovação escape.
          </p>
        </div>

        <ul className="grid gap-3">
          {HIGHLIGHTS.map((item) => (
            <li
              key={item.title}
              className="group flex items-center gap-4 rounded-2xl border border-white/5 bg-forest-900/20 p-4 backdrop-blur-md transition-all duration-500 hover:border-emerald-500/30 hover:bg-forest-900/40"
            >
              <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-white/5 text-forest-200 transition-colors duration-300 group-hover:bg-emerald-500/20 group-hover:text-emerald-400">
                <Icon name={item.icon} size={22} />
              </span>
              <span className="flex min-w-0 flex-col gap-0.5">
                <span className="text-sm font-semibold tracking-tight text-forest-100">
                  {item.title}
                </span>
                <span className="text-xs leading-relaxed text-forest-300">{item.text}</span>
              </span>
            </li>
          ))}
        </ul>
      </div>

      <p className="relative font-mono text-xs text-forest-300">© Brokia · brokia.digital</p>
    </aside>
  );
}

export interface AuthShellProps {
  /** Sobrelinha acima do título (índice do DS). */
  eyebrow?: string;
  title: ReactNode;
  description?: ReactNode;
  children: ReactNode;
  /** Links abaixo do cartão (ex.: "Ainda não tem conta?"). */
  footer?: ReactNode;
  /** Largura do cartão: `md` para formulários simples, `lg` para o cadastro em etapas. */
  width?: 'md' | 'lg';
}

export function AuthShell({
  eyebrow,
  title,
  description,
  children,
  footer,
  width = 'md',
}: AuthShellProps) {
  return (
    <div className="grid min-h-dvh bg-forest-50 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <AsidePanel />

      <main className="relative flex min-w-0 flex-col">
        {/* Celular e tablet: faixa escura compacta com a marca; o cartão sobe sobre ela. */}
        <div className="relative overflow-hidden bg-forest-950 px-6 pt-6 pb-28 lg:hidden">
          <DarkBackdrop />
          <div className="relative flex items-center justify-between">
            <Brand dark />
            <Link
              href="/"
              className="text-xs font-medium tracking-wide text-white/70 uppercase transition-colors hover:text-white"
            >
              Início
            </Link>
          </div>
        </div>

        <div className="hidden justify-end px-12 pt-10 lg:flex">
          <Link
            href="/"
            className="group inline-flex items-center gap-2 text-xs font-bold tracking-widest text-forest-950 uppercase transition-colors hover:text-emerald-700"
          >
            <Icon
              name="lucide:arrow-left"
              size={16}
              className="transition-transform group-hover:-translate-x-1"
            />
            Voltar ao início
          </Link>
        </div>

        <div className="-mt-20 flex flex-1 items-start justify-center px-4 pb-12 sm:px-6 lg:mt-0 lg:items-center lg:px-12 lg:py-10">
          <div className={cn('w-full animate-rise', width === 'lg' ? 'max-w-2xl' : 'max-w-md')}>
            <div className="rounded-card border border-forest-900/5 bg-white p-6 shadow-2xl shadow-forest-900/5 sm:p-10">
              <header className="mb-8 flex flex-col gap-3">
                {eyebrow && (
                  <span className="text-xs font-medium tracking-widest text-forest-600 uppercase">
                    {eyebrow}
                  </span>
                )}
                <h1 className="font-display text-3xl leading-tight font-light tracking-tighter text-forest-950 sm:text-4xl">
                  {title}
                </h1>
                {description && (
                  <p className="text-sm leading-relaxed text-forest-600 sm:text-base">
                    {description}
                  </p>
                )}
              </header>
              {children}
            </div>
            {footer && <div className="mt-6 text-center text-sm text-forest-700">{footer}</div>}
          </div>
        </div>
      </main>
    </div>
  );
}

/** Mensagem de destaque dentro de formulários (sucesso, aviso, erro). */
export function Callout({
  tone = 'info',
  title,
  children,
  className,
}: {
  tone?: 'info' | 'success' | 'warning' | 'danger';
  title?: ReactNode;
  children?: ReactNode;
  className?: string;
}) {
  const styles = {
    info: {
      box: 'border-forest-900/5 bg-forest-50 text-forest-800',
      icon: 'lucide:info' as const,
      ic: 'text-forest-600',
    },
    success: {
      box: 'border-emerald-500/20 bg-emerald-50 text-emerald-900',
      icon: 'lucide:circle-check' as const,
      ic: 'text-emerald-600',
    },
    warning: {
      box: 'border-warning-200 bg-warning-50 text-warning-800',
      icon: 'lucide:triangle-alert' as const,
      ic: 'text-warning-600',
    },
    danger: {
      box: 'border-danger-200 bg-danger-50 text-danger-700',
      icon: 'lucide:circle-alert' as const,
      ic: 'text-danger-600',
    },
  }[tone];
  return (
    <div
      role={tone === 'danger' ? 'alert' : 'status'}
      className={cn(
        'flex gap-3 rounded-2xl border p-4 text-sm leading-relaxed',
        styles.box,
        className,
      )}
    >
      <Icon name={styles.icon} size={20} className={cn('mt-px shrink-0', styles.ic)} />
      <div className="flex flex-col gap-1">
        {title && <p className="font-semibold">{title}</p>}
        {children}
      </div>
    </div>
  );
}
