import Link from 'next/link';
import { cn } from '@/lib/cn';
import { Icon } from '@/components/ui/icon';

/**
 * Marca Brokia no padrão do logo do DS: ícone solar linear 28 px + nome uppercase
 * (text-xl, tracking-tight). `dark` = sobre forest-950.
 */
export function Brand({
  dark,
  href = '/',
  compact,
  className,
}: {
  dark?: boolean;
  href?: string;
  compact?: boolean;
  className?: string;
}) {
  return (
    <Link
      href={href}
      aria-label="Brokia — início"
      className={cn(
        'inline-flex items-center gap-2 transition-opacity hover:opacity-80',
        dark ? 'text-white' : 'text-forest-950',
        className,
      )}
    >
      <span
        className={cn(
          'flex size-9 items-center justify-center rounded-xl',
          dark
            ? 'bg-emerald-500/10 text-emerald-400 ring-1 ring-emerald-500/20'
            : 'bg-forest-950 text-emerald-400',
        )}
      >
        <Icon name="solar:shield-check-linear" size={22} />
      </span>
      {!compact && <span className="text-xl font-normal tracking-tight uppercase">Brokia</span>}
    </Link>
  );
}
