'use client';

import { QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { Toaster } from '@/components/ui/toast';
import { getQueryClient } from '@/lib/query-client';
import { configureZod } from '@/lib/zod-config';

// Mensagens do Zod em pt-BR (PRD, seção 5.5).
configureZod();

export function Providers({ children }: { children: ReactNode }) {
  const queryClient = getQueryClient();
  return (
    <QueryClientProvider client={queryClient}>
      {children}
      <Toaster />
    </QueryClientProvider>
  );
}
