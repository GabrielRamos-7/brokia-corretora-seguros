// Itens da barra lateral (PRD, seção 12.5), filtrados por `permissions` de GET /api/v1/me.
// `soon: true` marca módulos cujas telas chegam nas próximas sprints: aparecem desabilitados
// ("Em breve") em vez de levar a uma página inexistente. Ao entregar a tela, basta remover a marca.
import type { TenantRole } from '@brokia/shared';
import type { IconName } from '@/components/ui/icons';
import type { Permissions } from '@/hooks/use-permissions';

export interface NavItem {
  label: string;
  href: string;
  icon: IconName;
  visible: (p: Permissions) => boolean;
  soon?: boolean;
}

export interface NavGroup {
  label: string | null;
  items: NavItem[];
}

const isPortfolioRole = (role: TenantRole | null) => role === 'agent' || role === 'producer';

export const NAV_GROUPS: NavGroup[] = [
  {
    label: null,
    items: [
      {
        label: 'Dashboard',
        href: '/dashboard',
        icon: 'lucide:layout-dashboard',
        visible: (p) => p.can('dashboard', 'read'),
      },
    ],
  },
  {
    label: 'Operação',
    items: [
      {
        label: 'CRM',
        href: '/crm',
        icon: 'lucide:kanban',
        visible: (p) => p.can('deal', 'read'),
        soon: true,
      },
      {
        label: 'Clientes',
        href: '/clients',
        icon: 'lucide:users',
        visible: (p) => p.can('client', 'read'),
        soon: true,
      },
      {
        label: 'Propostas',
        href: '/proposals',
        icon: 'lucide:file-pen-line',
        visible: (p) => p.can('proposal', 'read'),
        soon: true,
      },
      {
        label: 'Apólices',
        href: '/policies',
        icon: 'lucide:shield-check',
        visible: (p) => p.can('policy', 'read'),
        soon: true,
      },
      {
        label: 'Endossos',
        href: '/endorsements',
        icon: 'lucide:file-text',
        visible: (p) => p.can('endorsement', 'read'),
        soon: true,
      },
      {
        label: 'Sinistros',
        href: '/claims',
        icon: 'lucide:siren',
        visible: (p) => p.can('claim', 'read'),
        soon: true,
      },
      {
        label: 'Renovações',
        href: '/renewals',
        icon: 'lucide:repeat',
        visible: (p) => p.can('renewal', 'read'),
        soon: true,
      },
    ],
  },
  {
    label: 'Financeiro e análise',
    items: [
      {
        label: 'Comissões',
        href: '/commissions',
        icon: 'lucide:wallet',
        visible: (p) => p.can('commission', 'read'),
        soon: true,
      },
      {
        label: 'Meus repasses',
        href: '/my-splits',
        icon: 'lucide:wallet',
        visible: (p) => isPortfolioRole(p.role) && p.can('commissionSplit', 'read'),
        soon: true,
      },
      {
        label: 'Relatórios',
        href: '/reports',
        icon: 'lucide:chart-bar',
        visible: (p) => p.can('report', 'portfolio'),
        soon: true,
      },
      {
        label: 'Chat IA',
        href: '/chat',
        icon: 'lucide:bot',
        visible: (p) => p.can('ai', 'chat'),
        soon: true,
      },
    ],
  },
  {
    label: 'Cadastros',
    items: [
      {
        label: 'Seguradoras',
        href: '/insurers',
        icon: 'lucide:landmark',
        visible: (p) => p.can('insurer', 'read'),
        soon: true,
      },
      {
        label: 'Ramos',
        href: '/lines',
        icon: 'lucide:layers',
        visible: (p) => p.can('insurer', 'read'),
        soon: true,
      },
      {
        label: 'Agentes',
        href: '/agents',
        icon: 'lucide:briefcase',
        visible: (p) => p.can('partner', 'read') && p.role !== 'producer',
        soon: true,
      },
      {
        label: 'Produtores',
        href: '/producers',
        icon: 'lucide:user-round',
        visible: (p) => p.can('partner', 'read'),
        soon: true,
      },
    ],
  },
  {
    label: 'Configurações',
    items: [
      {
        label: 'Corretora',
        href: '/settings/brokerage',
        icon: 'lucide:building-2',
        visible: (p) => p.can('organization', 'read'),
        soon: true,
      },
      {
        label: 'Membros',
        href: '/settings/members',
        icon: 'lucide:user-plus',
        visible: (p) => p.can('member', 'read'),
        soon: true,
      },
      {
        label: 'Etapas do CRM',
        href: '/settings/pipeline',
        icon: 'lucide:kanban',
        visible: (p) => p.can('pipeline', 'update'),
        soon: true,
      },
      {
        label: 'Auditoria',
        href: '/settings/audit',
        icon: 'lucide:file-text',
        visible: (p) => p.can('auditLog', 'read'),
        soon: true,
      },
    ],
  },
];

/** Grupos com os itens visíveis ao papel (grupos vazios somem). */
export function visibleNav(permissions: Permissions): NavGroup[] {
  return NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) => item.visible(permissions)),
  })).filter((group) => group.items.length > 0);
}

/** O item está ativo para o caminho atual? */
export function isActive(href: string, pathname: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}
