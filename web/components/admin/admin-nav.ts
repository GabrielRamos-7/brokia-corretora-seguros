// Menu da área do superadmin (PRD, seções 9.19 e 12.4). Todos os itens valem para o superadmin
// (o layout `(admin)` já barra os demais); o Bull Board é servido pela API e abre em nova aba.
import type { NavGroup } from '@/components/layout/nav-items';

const always = () => true;

export const ADMIN_NAV: NavGroup[] = [
  {
    label: null,
    items: [
      {
        label: 'Visão geral',
        href: '/admin',
        icon: 'lucide:layout-dashboard',
        visible: always,
        exact: true,
      },
    ],
  },
  {
    label: 'Plataforma',
    items: [
      {
        label: 'Corretoras',
        href: '/admin/brokerages',
        icon: 'lucide:building-2',
        visible: always,
      },
      { label: 'Usuários', href: '/admin/users', icon: 'lucide:users', visible: always },
      {
        label: 'Entidades',
        href: '/admin/entities',
        icon: 'lucide:layers',
        visible: always,
      },
    ],
  },
  {
    label: 'Operação',
    items: [
      {
        label: 'Auditoria',
        href: '/admin/audit-logs',
        icon: 'lucide:history',
        visible: always,
      },
      {
        label: 'Filas (Bull Board)',
        href: '/api/admin/queues',
        icon: 'lucide:server',
        visible: always,
        external: true,
      },
    ],
  },
];
