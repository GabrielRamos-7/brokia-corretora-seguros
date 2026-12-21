'use client';

// Toasts (PRD, seção 12.5): pílula de vidro escuro do DS (forest-950/90 + backdrop-blur,
// borda white/10), ícone por tom e saída automática. `toast.*` funciona fora de componentes.
import Link from 'next/link';
import { useEffect, useSyncExternalStore } from 'react';
import { cn } from '@/lib/cn';
import { Icon } from './icon';
import type { IconName } from './icons';

export type ToastTone = 'success' | 'error' | 'info' | 'warning';

export interface ToastItem {
  id: number;
  tone: ToastTone;
  title: string;
  description?: string;
  action?: { label: string; href: string };
  duration: number;
}

type ToastInput = Omit<ToastItem, 'id' | 'tone' | 'duration'> & { duration?: number };

let items: ToastItem[] = [];
let nextId = 1;
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

function push(tone: ToastTone, input: ToastInput | string) {
  const data = typeof input === 'string' ? { title: input } : input;
  const item: ToastItem = { id: nextId++, tone, duration: 5000, ...data };
  items = [...items.slice(-3), item];
  emit();
  return item.id;
}

export function dismissToast(id: number) {
  items = items.filter((t) => t.id !== id);
  emit();
}

export const toast = {
  success: (input: ToastInput | string) => push('success', input),
  error: (input: ToastInput | string) => push('error', input),
  info: (input: ToastInput | string) => push('info', input),
  warning: (input: ToastInput | string) => push('warning', input),
};

const EMPTY: ToastItem[] = [];

function useToasts() {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => items,
    () => EMPTY,
  );
}

const toneIcon: Record<ToastTone, { icon: IconName; className: string }> = {
  success: { icon: 'lucide:circle-check', className: 'text-emerald-400' },
  error: { icon: 'lucide:circle-alert', className: 'text-danger-200' },
  warning: { icon: 'lucide:triangle-alert', className: 'text-warning-200' },
  info: { icon: 'lucide:info', className: 'text-forest-300' },
};

function ToastView({ item }: { item: ToastItem }) {
  useEffect(() => {
    const timer = setTimeout(() => dismissToast(item.id), item.duration);
    return () => clearTimeout(timer);
  }, [item.id, item.duration]);

  const { icon, className } = toneIcon[item.tone];
  return (
    <li
      role={item.tone === 'error' ? 'alert' : 'status'}
      className="pointer-events-auto flex w-full animate-rise items-start gap-3 rounded-2xl border border-white/10 bg-forest-950/90 p-4 pr-3 text-white shadow-2xl shadow-forest-950/30 backdrop-blur-md"
    >
      <Icon name={icon} size={20} className={cn('mt-0.5 shrink-0', className)} />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <p className="text-sm leading-snug font-medium">{item.title}</p>
        {item.description && (
          <p className="text-xs leading-relaxed text-forest-300">{item.description}</p>
        )}
        {item.action && (
          <Link
            href={item.action.href}
            onClick={() => dismissToast(item.id)}
            className="mt-1 inline-block w-fit border-b border-white/20 pb-0.5 text-xs font-bold tracking-widest text-forest-200 uppercase transition-colors hover:border-emerald-400 hover:text-emerald-400"
          >
            {item.action.label}
          </Link>
        )}
      </div>
      <button
        type="button"
        aria-label="Fechar aviso"
        onClick={() => dismissToast(item.id)}
        className="flex size-7 shrink-0 items-center justify-center rounded-full text-forest-400 transition-colors hover:bg-white/10 hover:text-white"
      >
        <Icon name="lucide:x" size={16} />
      </button>
    </li>
  );
}

/** Região dos toasts: topo à direita no desktop, base no celular. */
export function Toaster() {
  const list = useToasts();
  return (
    <ol
      aria-live="polite"
      aria-label="Avisos"
      className="pointer-events-none fixed inset-x-4 bottom-4 z-[60] flex flex-col gap-3 sm:inset-x-auto sm:top-6 sm:right-6 sm:bottom-auto sm:w-96"
    >
      {list.map((item) => (
        <ToastView key={item.id} item={item} />
      ))}
    </ol>
  );
}
