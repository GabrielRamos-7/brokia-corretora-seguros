'use client';

// Barra lateral (PRD, seções 12.2 e 12.5): forest-950 com linhas de grade, texto white/70, item
// ativo emerald-400 sobre white/5. Recolhível no desktop; vira gaveta < 1024 px (AppShell).
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/cn';
import { Icon } from '@/components/ui/icon';
import type { MeResponse } from '@brokia/shared';
import { usePermissions } from '@/hooks/use-permissions';
import { Brand } from './brand';
import { isActive, visibleNav, type NavGroup, type NavItem } from './nav-items';

function NavLink({
  item,
  active,
  collapsed,
  onNavigate,
}: {
  item: NavItem;
  active: boolean;
  collapsed: boolean;
  onNavigate?: () => void;
}) {
  const content = (
    <>
      <span
        aria-hidden
        className={cn(
          'absolute top-1/2 left-0 h-5 w-0.5 -translate-y-1/2 rounded-full bg-emerald-400 transition-opacity duration-300',
          active ? 'opacity-100' : 'opacity-0',
        )}
      />
      <Icon
        name={item.icon}
        size={20}
        className={cn(
          'shrink-0 transition-colors duration-200',
          active
            ? 'text-emerald-400'
            : item.soon
              ? 'text-white/30'
              : 'text-white/60 group-hover:text-white',
        )}
      />
      {!collapsed && (
        <>
          <span className="min-w-0 flex-1 truncate">{item.label}</span>
          {item.external && (
            <Icon name="lucide:external-link" size={14} className="shrink-0 text-white/40" />
          )}
          {item.soon && (
            <span className="rounded border border-white/10 px-1.5 py-px font-mono text-[9px] tracking-wider text-forest-300 uppercase">
              Em breve
            </span>
          )}
        </>
      )}
    </>
  );

  const classes = cn(
    'group relative flex h-10 items-center gap-3 rounded-xl text-sm font-medium transition-all duration-200',
    collapsed ? 'justify-center px-0' : 'px-3',
    active
      ? 'bg-white/5 text-emerald-400'
      : item.soon
        ? 'cursor-not-allowed text-white/40'
        : 'text-white/70 hover:bg-white/5 hover:text-white',
  );

  if (item.soon) {
    return (
      <span
        className={classes}
        aria-disabled="true"
        title={collapsed ? `${item.label} (em breve)` : 'Disponível em breve'}
      >
        {content}
      </span>
    );
  }
  if (item.external) {
    return (
      <a
        href={item.href}
        target="_blank"
        rel="noopener noreferrer"
        className={classes}
        title={collapsed ? `${item.label} (nova aba)` : 'Abre em uma nova aba'}
        onClick={onNavigate}
      >
        {content}
      </a>
    );
  }
  return (
    <Link
      href={item.href}
      className={classes}
      aria-current={active ? 'page' : undefined}
      title={collapsed ? item.label : undefined}
      onClick={onNavigate}
    >
      {content}
    </Link>
  );
}

export interface SidebarProps {
  me: MeResponse;
  collapsed?: boolean;
  onToggleCollapse?: () => void;
  /** Fecha a gaveta ao navegar (celular). */
  onNavigate?: () => void;
  className?: string;
  /** Menu próprio (área do superadmin); sem ele, o menu da corretora filtrado por permissões. */
  groups?: NavGroup[];
  /** Destino da marca (padrão `/dashboard`). */
  homeHref?: string;
  /** Rótulo acessível da navegação. */
  navLabel?: string;
}

export function Sidebar({
  me,
  collapsed = false,
  onToggleCollapse,
  onNavigate,
  className,
  groups: customGroups,
  homeHref = '/dashboard',
  navLabel = 'Menu principal',
}: SidebarProps) {
  const pathname = usePathname();
  const permissions = usePermissions();
  const groups = customGroups ?? visibleNav(permissions);

  return (
    <div
      className={cn(
        'relative flex h-full flex-col overflow-hidden bg-forest-950 text-white',
        className,
      )}
    >
      <div aria-hidden className="bg-grid-dark pointer-events-none absolute inset-0 opacity-60" />
      <div
        aria-hidden
        className="pointer-events-none absolute -top-32 -left-20 size-80 rounded-full bg-emerald-500/10 blur-[100px]"
      />

      <div
        className={cn(
          'relative flex h-20 shrink-0 items-center',
          collapsed ? 'justify-center' : 'px-6',
        )}
      >
        <Brand dark href={homeHref} compact={collapsed} />
      </div>

      <nav
        aria-label={navLabel}
        className="scrollbar-none relative flex-1 overflow-y-auto px-3 pb-6"
      >
        {groups.map((group, index) => (
          <div key={group.label ?? index} className={cn(index > 0 && 'mt-6')}>
            {group.label &&
              (collapsed ? (
                <div aria-hidden className="mx-auto mb-3 h-px w-6 bg-white/10" />
              ) : (
                <p className="mb-2 px-3 text-[10px] font-semibold tracking-widest text-forest-300 uppercase">
                  {group.label}
                </p>
              ))}
            <ul className="flex flex-col gap-0.5">
              {group.items.map((item) => (
                <li key={item.href}>
                  <NavLink
                    item={item}
                    active={item.exact ? pathname === item.href : isActive(item.href, pathname)}
                    collapsed={collapsed}
                    onNavigate={onNavigate}
                  />
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>

      <div className="relative shrink-0 border-t border-white/5 p-3">
        {!collapsed && !customGroups && me.brokerage && (
          <div className="mb-3 flex items-center justify-between gap-3 rounded-2xl border border-white/5 bg-forest-900/30 px-4 py-3">
            <div className="flex min-w-0 flex-col">
              <span className="text-[10px] font-medium tracking-widest text-forest-300 uppercase">
                Plano
              </span>
              <span className="truncate text-sm font-medium text-white">
                {me.brokerage.plan === 'FREE'
                  ? 'Free'
                  : me.brokerage.plan === 'PRO'
                    ? 'Pro'
                    : 'Enterprise'}
              </span>
            </div>
            {me.brokerage.status === 'SUSPENDED' ? (
              <span className="flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-2.5 py-1">
                <span className="size-1.5 rounded-full bg-danger-600" />
                <span className="text-[10px] font-medium tracking-wider text-white/70 uppercase">
                  Suspensa
                </span>
              </span>
            ) : (
              <span className="flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-2.5 py-1">
                <span className="size-1.5 animate-pulse rounded-full bg-emerald-400" />
                <span className="text-[10px] font-medium tracking-wider text-emerald-200 uppercase">
                  Ativo
                </span>
              </span>
            )}
          </div>
        )}
        {onToggleCollapse && (
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={collapsed ? 'Expandir menu' : 'Recolher menu'}
            className={cn(
              'flex h-10 w-full items-center gap-3 rounded-xl text-sm text-white/70 transition-colors hover:bg-white/5 hover:text-white',
              collapsed ? 'justify-center' : 'px-3',
            )}
          >
            <Icon
              name={collapsed ? 'lucide:panel-left-open' : 'lucide:panel-left-close'}
              size={20}
            />
            {!collapsed && 'Recolher menu'}
          </button>
        )}
      </div>
    </div>
  );
}
