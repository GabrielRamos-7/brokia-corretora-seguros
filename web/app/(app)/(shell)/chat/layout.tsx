// Chat IA (PRD, seção 12.3): a tela fica no LAYOUT para continuar montada entre /chat e
// /chat/[sessionId] (a primeira mensagem cria a conversa e troca a URL sem interromper o
// streaming). As páginas só definem a rota e o título.
import { Suspense, type ReactNode } from 'react';
import { ChatScreen } from '@/components/ai/chat/chat-screen';
import { ListSkeleton } from '@/components/layout/detail-states';

export default function ChatLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <Suspense fallback={<ListSkeleton />}>
        <ChatScreen />
      </Suspense>
      {children}
    </>
  );
}
