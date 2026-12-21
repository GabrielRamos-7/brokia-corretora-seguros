'use client';

// Busca do topo (PRD, seção 12.5): por enquanto navega entre as telas disponíveis ao papel
// (Ctrl/⌘ + K). A busca de registros (clientes, apólices...) entra com os módulos de cadastro.
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { cn } from '@/lib/cn';
import { Icon } from '@/components/ui/icon';
import type { IconName } from '@/components/ui/icons';
import { usePermissions } from '@/hooks/use-permissions';
import { visibleNav } from './nav-items';

interface Entry {
  label: string;
  group: string;
  href: string;
  icon: IconName;
}

const EXTRA: Entry[] = [
  { label: 'Notificações', group: 'Conta', href: '/notifications', icon: 'lucide:bell' },
  { label: 'Meu perfil', group: 'Conta', href: '/profile', icon: 'lucide:user' },
];

const normalize = (value: string) =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

function Palette({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const permissions = usePermissions();
  const [query, setQuery] = useState('');
  const [cursor, setCursor] = useState(0);
  const listRef = useRef<HTMLUListElement>(null);

  const entries = useMemo<Entry[]>(() => {
    const nav = visibleNav(permissions).flatMap((group) =>
      group.items
        .filter((item) => !item.soon)
        .map((item) => ({
          label: item.label,
          group: group.label ?? 'Início',
          href: item.href,
          icon: item.icon,
        })),
    );
    return [...nav, ...EXTRA];
  }, [permissions]);

  const results = useMemo(() => {
    const q = normalize(query.trim());
    return q ? entries.filter((e) => normalize(`${e.label} ${e.group}`).includes(q)) : entries;
  }, [entries, query]);

  const go = (entry: Entry | undefined) => {
    if (!entry) return;
    onClose();
    router.push(entry.href);
  };

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setCursor((c) => Math.min(results.length - 1, c + 1));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setCursor((c) => Math.max(0, c - 1));
    } else if (event.key === 'Enter') {
      event.preventDefault();
      go(results[cursor]);
    }
  };

  useEffect(() => {
    listRef.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [cursor]);

  return (
    <div className="overflow-hidden rounded-panel border border-forest-900/5 bg-white shadow-2xl shadow-forest-950/20">
      <div className="flex items-center gap-3 border-b border-forest-900/5 px-5">
        <Icon name="lucide:search" size={20} className="text-forest-500" />
        <input
          autoFocus
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setCursor(0);
          }}
          onKeyDown={onKeyDown}
          placeholder="Ir para…"
          aria-label="Buscar telas"
          role="combobox"
          aria-expanded
          aria-controls="quick-search-results"
          aria-activedescendant={results[cursor] ? `qs-${results[cursor].href}` : undefined}
          className="h-16 flex-1 bg-transparent text-base text-forest-950 placeholder:text-forest-400 focus:outline-none"
        />
        <kbd className="hidden rounded-md border border-forest-900/10 bg-forest-50 px-1.5 py-0.5 font-mono text-[10px] text-forest-600 sm:block">
          Esc
        </kbd>
      </div>
      <ul
        ref={listRef}
        id="quick-search-results"
        role="listbox"
        className="max-h-[50dvh] overflow-y-auto p-2"
      >
        {results.length === 0 && (
          <li className="px-4 py-10 text-center text-sm text-forest-600">
            Nenhuma tela encontrada para “{query}”.
          </li>
        )}
        {results.map((entry, index) => (
          <li
            key={entry.href}
            id={`qs-${entry.href}`}
            role="option"
            aria-selected={index === cursor}
            onMouseEnter={() => setCursor(index)}
            onClick={() => go(entry)}
            className={cn(
              'flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 transition-colors',
              index === cursor ? 'bg-forest-950 text-white' : 'text-forest-800',
            )}
          >
            <span
              className={cn(
                'flex size-8 items-center justify-center rounded-lg',
                index === cursor ? 'bg-white/10 text-emerald-400' : 'bg-forest-50 text-forest-600',
              )}
            >
              <Icon name={entry.icon} size={18} />
            </span>
            <span className="flex-1 text-sm font-medium">{entry.label}</span>
            <span
              className={cn('text-xs', index === cursor ? 'text-forest-300' : 'text-forest-600')}
            >
              {entry.group}
            </span>
            {index === cursor && (
              <Icon name="lucide:corner-down-left" size={14} className="text-forest-300" />
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function QuickSearch() {
  const [open, setOpen] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
    return () => {
      if (dialog.open) dialog.close();
    };
  }, [open]);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Buscar telas"
        className="group flex h-11 items-center gap-3 rounded-2xl border border-forest-900/10 bg-white px-3 text-sm text-forest-600 shadow-sm shadow-forest-900/5 transition-all hover:border-emerald-500/30 md:w-72 md:px-4"
      >
        <Icon
          name="lucide:search"
          size={18}
          className="text-forest-500 group-hover:text-emerald-700"
        />
        <span className="hidden flex-1 text-left md:block">Buscar…</span>
        <kbd className="hidden rounded-md border border-forest-900/10 bg-forest-50 px-1.5 py-0.5 font-mono text-[10px] text-forest-600 md:block">
          Ctrl K
        </kbd>
      </button>
      <dialog
        ref={dialogRef}
        onCancel={(event) => {
          event.preventDefault();
          setOpen(false);
        }}
        onClick={(event) => {
          if (event.target === event.currentTarget) setOpen(false);
        }}
        aria-label="Busca rápida"
        className="mx-auto mt-[12dvh] w-[calc(100%-2rem)] max-w-xl bg-transparent p-0 backdrop:bg-forest-950/60 backdrop:backdrop-blur-sm open:animate-pop"
      >
        {open && <Palette onClose={() => setOpen(false)} />}
      </dialog>
    </>
  );
}
