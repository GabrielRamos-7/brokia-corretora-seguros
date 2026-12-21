// Contexto explícito de cada operação (PRD, seção 5.4.2). É a ÚNICA fonte do tenant.

export type TenantRole = 'owner' | 'admin' | 'manager' | 'staff' | 'agent' | 'producer';

export interface RequestContext {
  requestId: string;
  actor: 'user' | 'system'; // 'system' = jobs periódicos e seed
  userId: string | null; // null somente quando actor = 'system'
  brokerageId: string; // SEMPRE da sessão (ou do payload do job)
  role: TenantRole | 'system';
  agentId: string | null; // Agent vinculado ao usuário (papel agent)
  producerId: string | null; // Producer vinculado ao usuário (papel producer)
  isSuperadmin: boolean;
  ip: string | null;
  userAgent: string | null;
}

export interface PlatformContext {
  // rotas /api/v1/admin/* e Bull Board
  requestId: string;
  userId: string;
  isSuperadmin: true;
  ip: string | null;
  userAgent: string | null;
}
