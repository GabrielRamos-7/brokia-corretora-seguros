// Botões do DS (seção "Actions"): primário (gradiente #d1fae5 → #34d399), escuro sólido
// (forest-950 → emerald-600), secundário (pílula clara emerald-700), destaque (emerald-500 → 600).
// `ghost`, `danger` e `outline-dark` são derivados e documentados em "Componentes da aplicação".
import Link from 'next/link';
import type { ComponentProps, ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { Icon } from './icon';
import type { IconName } from './icons';

export type ButtonVariant =
  'primary' | 'dark' | 'secondary' | 'accent' | 'ghost' | 'danger' | 'outline-dark';
export type ButtonSize = 'sm' | 'md' | 'lg' | 'icon';

const base =
  'group/btn relative inline-flex shrink-0 select-none items-center justify-center gap-2 overflow-hidden whitespace-nowrap font-medium transition-all duration-300 disabled:pointer-events-none disabled:opacity-50 aria-busy:cursor-progress';

const variants: Record<ButtonVariant, string> = {
  primary:
    'rounded-xl bg-linear-to-r from-emerald-100 to-emerald-400 text-emerald-950 shadow-cta hover:shadow-lg hover:shadow-emerald-500/50',
  dark: 'rounded-xl bg-forest-950 text-white hover:bg-emerald-600 hover:shadow-lg hover:shadow-emerald-600/20',
  secondary:
    'rounded-full bg-white text-emerald-700 shadow-lg shadow-emerald-900/10 ring-1 ring-emerald-500/20 hover:bg-emerald-50 hover:text-emerald-800',
  accent:
    'rounded-xl bg-linear-to-r from-emerald-500 to-emerald-600 text-white hover:scale-[1.02] hover:shadow-lg hover:shadow-emerald-500/25',
  ghost: 'rounded-xl text-forest-700 hover:bg-forest-100 hover:text-forest-950',
  danger:
    'rounded-xl bg-danger-600 text-white hover:bg-danger-700 hover:shadow-lg hover:shadow-danger-600/20',
  'outline-dark':
    'rounded-xl border border-white/10 text-white hover:bg-white hover:text-forest-950',
};

const sizes: Record<ButtonSize, string> = {
  sm: 'h-9 px-4 text-sm',
  md: 'h-11 px-6 text-sm',
  lg: 'h-14 px-8 text-base',
  icon: 'size-10 text-sm',
};

export function buttonClasses(variant: ButtonVariant = 'primary', size: ButtonSize = 'md') {
  return cn(base, variants[variant], sizes[size]);
}

interface ContentProps {
  variant: ButtonVariant;
  loading?: boolean;
  icon?: IconName;
  iconRight?: IconName;
  children?: ReactNode;
}

function ButtonContent({ variant, loading, icon, iconRight, children }: ContentProps) {
  const iconSize = 18;
  return (
    <>
      {variant === 'primary' && (
        // Brilho do DS: camada white/20 que sobe de translate-y-full no hover (300 ms).
        <span
          aria-hidden
          className="absolute inset-0 translate-y-full bg-white/20 transition-transform duration-300 group-hover/btn:translate-y-0"
        />
      )}
      <span className="relative inline-flex items-center gap-2">
        {loading ? (
          <Icon name="lucide:loader-circle" size={iconSize} className="animate-spin" />
        ) : (
          icon && <Icon name={icon} size={iconSize} />
        )}
        {children}
        {iconRight && !loading && (
          <Icon
            name={iconRight}
            size={iconSize}
            className="transition-transform duration-300 group-hover/btn:translate-x-1"
          />
        )}
      </span>
    </>
  );
}

export interface ButtonProps extends ComponentProps<'button'> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  icon?: IconName;
  iconRight?: IconName;
}

export function Button({
  variant = 'primary',
  size = 'md',
  loading,
  icon,
  iconRight,
  className,
  children,
  disabled,
  type = 'button',
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={cn(buttonClasses(variant, size), className)}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...props}
    >
      <ButtonContent variant={variant} loading={loading} icon={icon} iconRight={iconRight}>
        {children}
      </ButtonContent>
    </button>
  );
}

export interface ButtonLinkProps extends ComponentProps<typeof Link> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: IconName;
  iconRight?: IconName;
}

export function ButtonLink({
  variant = 'primary',
  size = 'md',
  icon,
  iconRight,
  className,
  children,
  ...props
}: ButtonLinkProps) {
  return (
    <Link className={cn(buttonClasses(variant, size), className)} {...props}>
      <ButtonContent variant={variant} icon={icon} iconRight={iconRight}>
        {children}
      </ButtonContent>
    </Link>
  );
}

/** Link de texto do DS: uppercase, tracking-widest, seta que desliza no hover. */
export function ArrowLink({ className, children, ...props }: ComponentProps<typeof Link>) {
  return (
    <Link
      className={cn(
        'group/link inline-flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-emerald-700 transition-colors hover:text-emerald-800',
        className,
      )}
      {...props}
    >
      {children}
      <Icon
        name="lucide:arrow-right"
        size={16}
        className="transition-transform group-hover/link:translate-x-1"
      />
    </Link>
  );
}
