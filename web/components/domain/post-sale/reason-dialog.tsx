'use client';

// Modal com um motivo (recusar ou cancelar endosso, marcar renovação como perdida). O motivo é
// conferido com o mesmo limite dos contratos (3 a 500 caracteres); o erro da API volta no campo.
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Textarea } from '@/components/ui/textarea';

export function ReasonDialog({
  open,
  onClose,
  title,
  description,
  label = 'Motivo',
  confirmLabel,
  loading,
  error,
  onConfirm,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description: string;
  label?: string;
  confirmLabel: string;
  loading: boolean;
  /** Erro vindo da API (já em pt-BR). */
  error?: string | null;
  onConfirm: (reason: string) => void;
}) {
  const [value, setValue] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);

  const confirm = () => {
    const reason = value.trim();
    if (reason.length < 3) {
      setLocalError('Escreva o motivo com pelo menos 3 caracteres.');
      return;
    }
    if (reason.length > 500) {
      setLocalError('Use no máximo 500 caracteres.');
      return;
    }
    setLocalError(null);
    onConfirm(reason);
  };

  return (
    <Dialog
      open={open}
      onClose={() => {
        if (!loading) onClose();
      }}
      title={title}
      description={description}
      size="sm"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={loading}>
            Voltar
          </Button>
          <Button variant="danger" loading={loading} onClick={confirm}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      <Field label={label} error={localError ?? error ?? undefined}>
        <Textarea
          rows={4}
          value={value}
          onChange={(event) => {
            setValue(event.target.value);
            setLocalError(null);
          }}
        />
      </Field>
    </Dialog>
  );
}
