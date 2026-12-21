'use client';

// Painel lateral do cadastro/edição de item coberto (Drawer do DS, botões no rodapé).
import { useState } from 'react';
import type { CoveredItemResponse } from '@brokia/shared';
import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/dialog';
import { COVERED_ITEM_FORM_ID, CoveredItemForm } from './covered-item-form';

export function CoveredItemDrawer({
  open,
  onClose,
  clientId,
  item,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  clientId?: string;
  item?: CoveredItemResponse;
  onSaved?: (item: CoveredItemResponse) => void;
}) {
  const [pending, setPending] = useState(false);
  return (
    <Drawer
      open={open}
      onClose={() => {
        if (!pending) onClose();
      }}
      title={item ? 'Editar item coberto' : 'Novo item coberto'}
      className="max-w-xl"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={pending}>
            Cancelar
          </Button>
          <Button
            type="submit"
            form={COVERED_ITEM_FORM_ID}
            variant="dark"
            icon="lucide:check"
            loading={pending}
          >
            {item ? 'Salvar alterações' : 'Cadastrar item'}
          </Button>
        </>
      }
    >
      <CoveredItemForm
        clientId={clientId}
        item={item}
        onPendingChange={setPending}
        onSaved={(saved) => {
          onClose();
          onSaved?.(saved);
        }}
      />
    </Drawer>
  );
}
