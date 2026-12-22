// Itens e coberturas (formulário e detalhe da proposta; detalhe da apólice): cada item coberto
// com as coberturas escolhidas e os valores informados (importância segurada, franquia, prêmio).
// Os valores são exibidos como vieram; nenhum total é calculado aqui.
import type { ReactNode } from 'react';
import { COVERED_ITEM_TYPE_LABELS } from '@brokia/shared';
import { COVERED_ITEM_ICONS } from '@/components/domain/covered-items/fields';
import { Badge } from '@/components/ui/badge';
import { Card, CardHeader } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Icon } from '@/components/ui/icon';
import { cn } from '@/lib/cn';
import { formatMoney } from '@/lib/format';
import type { ItemView } from './item-view';

export function ItemsList({
  items,
  actions,
  itemBadge,
}: {
  items: ItemView[];
  /** Botões de cada item (editar, remover). */
  actions?: (item: ItemView) => ReactNode;
  /** Selo extra do item (ex.: "Excluído" na apólice). */
  itemBadge?: (item: ItemView) => ReactNode;
}) {
  return (
    <ul className="flex flex-col gap-4">
      {items.map((item) => (
        <li key={item.key} className="rounded-tile border border-forest-900/5 bg-forest-50/50">
          <div className="flex items-start gap-3 p-4 md:p-5">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-forest-900/5 bg-white text-forest-600">
              <Icon name={COVERED_ITEM_ICONS[item.coveredItem.type]} size={20} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="flex flex-wrap items-center gap-2 text-sm font-medium text-forest-950">
                {item.coveredItem.description}
                {itemBadge?.(item)}
              </p>
              <p className="text-xs text-forest-600">
                {COVERED_ITEM_TYPE_LABELS[item.coveredItem.type]}
                {item.coveredItem.identifier && (
                  <>
                    {' · '}
                    <span className="font-mono">{item.coveredItem.identifier}</span>
                  </>
                )}
              </p>
            </div>
            {actions && <div className="-mt-1 -mr-1 flex shrink-0 gap-1">{actions(item)}</div>}
          </div>
          <div className="overflow-x-auto border-t border-forest-900/5 bg-white/70">
            <table className="w-full min-w-md text-left text-sm">
              <thead>
                <tr className="border-b border-forest-900/5">
                  {['Cobertura', 'Importância segurada', 'Franquia', 'Prêmio'].map((h, i) => (
                    <th
                      key={h}
                      scope="col"
                      className={cn(
                        'px-4 py-2.5 text-[10px] font-semibold tracking-widest whitespace-nowrap text-forest-600 uppercase md:px-5',
                        i > 0 && 'text-right',
                      )}
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-forest-900/5">
                {item.coverages.map((c) => (
                  <tr key={c.coverageId}>
                    <td className="px-4 py-2.5 text-forest-800 md:px-5">
                      <span className="flex flex-wrap items-center gap-2">
                        {c.name}
                        {c.isBasic && <Badge tone="emerald">Básica</Badge>}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono whitespace-nowrap text-forest-950 md:px-5">
                      {formatMoney(c.insuredAmount)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono whitespace-nowrap text-forest-700 md:px-5">
                      {formatMoney(c.deductibleAmount) || '—'}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono whitespace-nowrap text-forest-700 md:px-5">
                      {formatMoney(c.premiumAmount) || '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {item.notes && (
            <p className="border-t border-forest-900/5 px-4 py-3 text-xs leading-relaxed whitespace-pre-line text-forest-700 md:px-5">
              {item.notes}
            </p>
          )}
        </li>
      ))}
    </ul>
  );
}

export function ProposalItemsCard({
  items,
  title = 'Itens e coberturas',
  description,
  headerActions,
  actions,
  itemBadge,
  emptyAction,
  emptyText = 'Nenhum item na proposta.',
}: {
  items: ItemView[];
  title?: string;
  description?: ReactNode;
  headerActions?: ReactNode;
  actions?: (item: ItemView) => ReactNode;
  itemBadge?: (item: ItemView) => ReactNode;
  emptyAction?: ReactNode;
  emptyText?: string;
}) {
  return (
    <Card>
      <CardHeader title={title} description={description} actions={headerActions} />
      {items.length === 0 ? (
        <EmptyState
          icon="lucide:shield-plus"
          title={emptyText}
          description="Cada item coberto do cliente entra com as coberturas do ramo e as importâncias seguradas."
          action={emptyAction}
          className="py-10"
        />
      ) : (
        <ItemsList items={items} actions={actions} itemBadge={itemBadge} />
      )}
    </Card>
  );
}
