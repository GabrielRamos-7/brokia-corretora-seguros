'use client';

// Ícone do DS (PRD, seção 12.2): @iconify/react na versão offline, com as coleções registradas
// localmente (só os ícones de icons.ts). Nenhuma chamada à API do Iconify em runtime.
import { Icon as IconifyIcon, addCollection } from '@iconify/react/offline';
import { ICON_COLLECTIONS } from './icon-data';
import type { IconName } from './icons';

for (const collection of ICON_COLLECTIONS) addCollection(collection);

export interface IconProps {
  name: IconName;
  /** Tamanho em px (DS: 16–24 na interface, 24–32 em destaques). */
  size?: number;
  className?: string;
  /** Texto para leitores de tela; sem ele o ícone é decorativo. */
  label?: string;
}

export function Icon({ name, size = 20, className, label }: IconProps) {
  return (
    <IconifyIcon
      icon={name}
      width={size}
      height={size}
      className={className}
      aria-hidden={label ? undefined : true}
      aria-label={label}
      role={label ? 'img' : undefined}
    />
  );
}
