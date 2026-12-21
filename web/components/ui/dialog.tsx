'use client';

// Modal e gaveta sobre `<dialog>` nativo (PRD, seção 12.5): foco preso pelo navegador (showModal),
// Esc fecha, clique fora fecha. Superfície = painel branco do DS; fundo forest-950/60 com blur.
import { useEffect, useId, useRef, type ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { Icon } from './icon';

function useNativeDialog(open: boolean, onClose: () => void) {
  const ref = useRef<HTMLDialogElement>(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
    // Rota escondida pelo <Activity> do Next também fecha o modal.
    return () => {
      if (dialog.open) dialog.close();
    };
  }, [open]);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    const handleCancel = (event: Event) => {
      event.preventDefault();
      onCloseRef.current();
    };
    const handleClick = (event: MouseEvent) => {
      if (event.target === dialog) onCloseRef.current();
    };
    dialog.addEventListener('cancel', handleCancel);
    dialog.addEventListener('click', handleClick);
    return () => {
      dialog.removeEventListener('cancel', handleCancel);
      dialog.removeEventListener('click', handleClick);
    };
  }, []);

  return ref;
}

function CloseButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Fechar"
      className="flex size-10 shrink-0 items-center justify-center rounded-full border border-forest-900/10 text-forest-500 transition-all duration-300 hover:border-emerald-500/30 hover:bg-emerald-50 hover:text-emerald-700"
    >
      <Icon name="lucide:x" size={18} />
    </button>
  );
}

export interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
  size?: 'sm' | 'md' | 'lg';
}

const widths = { sm: 'max-w-md', md: 'max-w-lg', lg: 'max-w-2xl' };

export function Dialog({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  size = 'md',
}: DialogProps) {
  const ref = useNativeDialog(open, onClose);
  const titleId = useId();
  const descId = useId();
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      aria-describedby={description ? descId : undefined}
      className={cn(
        'm-auto w-[calc(100%-2rem)] overflow-visible bg-transparent p-0 backdrop:bg-forest-950/60 backdrop:backdrop-blur-sm open:animate-pop',
        widths[size],
      )}
    >
      {open && (
        <div className="max-h-[85dvh] overflow-y-auto rounded-panel border border-forest-900/5 bg-white p-6 shadow-2xl shadow-forest-950/20 md:p-8">
          <div className="mb-6 flex items-start justify-between gap-4">
            <div className="flex flex-col gap-2">
              <h2
                id={titleId}
                className="font-display text-2xl font-light tracking-tight text-forest-950"
              >
                {title}
              </h2>
              {description && (
                <p id={descId} className="text-sm leading-relaxed text-forest-600">
                  {description}
                </p>
              )}
            </div>
            <CloseButton onClick={onClose} />
          </div>
          {children}
          {footer && (
            <div className="mt-8 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
              {footer}
            </div>
          )}
        </div>
      )}
    </dialog>
  );
}

export interface DrawerProps {
  open: boolean;
  onClose: () => void;
  /** Título visível; em `bare` vira só rótulo acessível. */
  title: string;
  side?: 'left' | 'right';
  /** Sem cabeçalho nem fundo branco: o conteúdo desenha a própria superfície (ex.: menu escuro). */
  bare?: boolean;
  children?: ReactNode;
  footer?: ReactNode;
  className?: string;
}

/** Painel lateral (formulários de cadastro e menu em gaveta < 1024 px). */
export function Drawer({
  open,
  onClose,
  title,
  side = 'right',
  bare,
  children,
  footer,
  className,
}: DrawerProps) {
  const ref = useNativeDialog(open, onClose);
  const titleId = useId();
  return (
    <dialog
      ref={ref}
      aria-labelledby={bare ? undefined : titleId}
      aria-label={bare ? title : undefined}
      className={cn(
        'fixed inset-y-0 m-0 h-dvh max-h-none w-full max-w-md bg-transparent p-0 backdrop:bg-forest-950/60 backdrop:backdrop-blur-sm',
        side === 'right'
          ? 'right-0 left-auto open:animate-drawer-right'
          : 'left-0 open:animate-drawer-left',
        bare && 'max-w-xs',
        className,
      )}
    >
      {open &&
        (bare ? (
          children
        ) : (
          <div className="flex h-full flex-col bg-white shadow-2xl shadow-forest-950/20">
            <div className="flex items-center justify-between gap-4 border-b border-forest-900/5 px-6 py-5">
              <h2
                id={titleId}
                className="font-display text-xl font-light tracking-tight text-forest-950"
              >
                {title}
              </h2>
              <CloseButton onClick={onClose} />
            </div>
            <div className="flex-1 overflow-y-auto px-6 py-6">{children}</div>
            {footer && (
              <div className="flex justify-end gap-3 border-t border-forest-900/5 px-6 py-4">
                {footer}
              </div>
            )}
          </div>
        ))}
    </dialog>
  );
}
