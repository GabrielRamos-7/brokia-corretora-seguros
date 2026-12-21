'use client';

// Painel suspenso (menus do topo): fecha com clique fora, Esc e ao navegar. Superfície = cartão
// branco do DS (rounded-tile, borda forest-900/5, sombra forest-900/10) com entrada "pop".
import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { cn } from '@/lib/cn';

export interface PopoverRenderProps {
  open: boolean;
  close: () => void;
  toggle: () => void;
  triggerProps: {
    'aria-expanded': boolean;
    'aria-controls': string;
    'aria-haspopup': 'menu' | 'dialog';
    onClick: () => void;
  };
}

export interface PopoverProps {
  trigger: (props: PopoverRenderProps) => ReactNode;
  children: (props: { close: () => void }) => ReactNode;
  align?: 'start' | 'end';
  role?: 'menu' | 'dialog';
  label: string;
  className?: string;
}

export function Popover({
  trigger,
  children,
  align = 'end',
  role = 'menu',
  label,
  className,
}: PopoverProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const panelId = useId();
  const close = useCallback(() => setOpen(false), []);
  const toggle = useCallback(() => setOpen((v) => !v), []);

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        (rootRef.current?.querySelector('[aria-controls]') as HTMLElement | null)?.focus();
      }
    };
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey);
      // Rota escondida pelo <Activity>: não volta aberto.
      setOpen(false);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative">
      {trigger({
        open,
        close,
        toggle,
        triggerProps: {
          'aria-expanded': open,
          'aria-controls': panelId,
          'aria-haspopup': role,
          onClick: toggle,
        },
      })}
      {open && (
        <div
          id={panelId}
          role={role}
          aria-label={label}
          className={cn(
            'absolute top-full z-50 mt-3 origin-top animate-pop rounded-tile border border-forest-900/5 bg-white shadow-2xl shadow-forest-900/10',
            align === 'end' ? 'right-0' : 'left-0',
            className,
          )}
        >
          {children({ close })}
        </div>
      )}
    </div>
  );
}

/** Item de menu padrão (ícone + rótulo), como botão ou conteúdo livre. */
export function MenuItem({
  children,
  onClick,
  danger,
  className,
}: {
  children: ReactNode;
  onClick?: () => void;
  danger?: boolean;
  className?: string;
}) {
  return (
    <button
      type="button"
      role="menuitem"
      onClick={onClick}
      className={cn(
        'flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm transition-colors',
        danger
          ? 'text-danger-700 hover:bg-danger-50'
          : 'text-forest-800 hover:bg-forest-50 hover:text-forest-950',
        className,
      )}
    >
      {children}
    </button>
  );
}
