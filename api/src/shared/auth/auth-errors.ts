// Mensagens pt-BR para os códigos de erro do Better Auth (PRD: toda mensagem ao usuário em pt-BR).
// O `code` original é mantido, para o frontend (lib/auth-errors.ts) decidir o que fazer.

const MESSAGES: Record<string, string> = {
  INVALID_EMAIL_OR_PASSWORD: 'E-mail ou senha inválidos.',
  INVALID_EMAIL: 'E-mail inválido.',
  INVALID_PASSWORD: 'Senha incorreta.',
  EMAIL_NOT_VERIFIED:
    'Confirme seu e-mail antes de entrar. Enviamos um novo link para a sua caixa de entrada.',
  PASSWORD_TOO_SHORT: 'A senha deve ter no mínimo 10 caracteres.',
  PASSWORD_TOO_LONG: 'A senha deve ter no máximo 128 caracteres.',
  INVALID_TOKEN: 'Link inválido ou expirado. Solicite um novo.',
  TOKEN_EXPIRED: 'Link expirado. Solicite um novo.',
  USER_NOT_FOUND: 'Usuário não encontrado.',
  USER_ALREADY_EXISTS: 'Já existe uma conta com este e-mail.',
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: 'Já existe uma conta com este e-mail.',
  CREDENTIAL_ACCOUNT_NOT_FOUND: 'Conta sem senha cadastrada.',
  SESSION_EXPIRED: 'Sessão expirada. Faça login novamente.',
  SESSION_NOT_FRESH: 'Por segurança, faça login novamente para continuar.',
  FAILED_TO_GET_SESSION: 'Não foi possível validar a sessão. Faça login novamente.',
  FAILED_TO_CREATE_SESSION: 'Não foi possível iniciar a sessão. Tente novamente.',
  FAILED_TO_UPDATE_USER: 'Não foi possível atualizar o usuário. Tente novamente.',
  EMAIL_ALREADY_VERIFIED: 'Este e-mail já foi confirmado.',
  EMAIL_CAN_NOT_BE_UPDATED: 'O e-mail não pode ser alterado.',
  CHANGE_EMAIL_DISABLED: 'A troca de e-mail está desativada.',
  VERIFICATION_EMAIL_NOT_ENABLED: 'A confirmação de e-mail não está disponível.',
  INVALID_ORIGIN: 'Origem da requisição não permitida.',
  MISSING_OR_NULL_ORIGIN: 'Origem da requisição ausente.',
  CROSS_SITE_NAVIGATION_LOGIN_BLOCKED:
    'Login bloqueado por segurança. Acesse o Brokia diretamente.',
  INVALID_CALLBACK_URL: 'URL de retorno inválida.',
  INVALID_REDIRECT_URL: 'URL de redirecionamento inválida.',
  INVALID_ERROR_CALLBACK_URL: 'URL de retorno inválida.',
  INVALID_NEW_USER_CALLBACK_URL: 'URL de retorno inválida.',
  CALLBACK_URL_REQUIRED: 'URL de retorno obrigatória.',
  VALIDATION_ERROR: 'Dados inválidos.',
  MISSING_FIELD: 'Preencha os campos obrigatórios.',
  FIELD_NOT_ALLOWED: 'Campo não permitido.',
  BODY_MUST_BE_AN_OBJECT: 'Dados inválidos.',
  BANNED_USER: 'Usuário bloqueado. Contate o suporte.',
  ORGANIZATION_NOT_FOUND: 'Corretora não encontrada.',
  USER_IS_NOT_A_MEMBER_OF_THE_ORGANIZATION: 'Você não faz parte desta corretora.',
  NO_ACTIVE_ORGANIZATION: 'Selecione uma corretora para continuar.',
  MEMBER_NOT_FOUND: 'Membro não encontrado.',
  UNAUTHORIZED: 'Faça login para continuar.',
  FORBIDDEN: 'Você não tem permissão para esta ação.',
  NOT_FOUND: 'Rota não encontrada.',
};

const BY_STATUS: Record<number, string> = {
  400: 'Dados inválidos.',
  401: 'Faça login para continuar.',
  403: 'Você não tem permissão para esta ação.',
  404: 'Rota não encontrada.',
  405: 'Método não permitido.',
  415: 'Tipo de conteúdo não suportado.',
  429: 'Muitas requisições. Tente novamente em instantes.',
};

const INTERNAL = 'Erro interno. Tente novamente; se persistir, contate o suporte.';

/** Mensagem pt-BR para um erro do Better Auth (por código; senão, pelo status HTTP). */
export function translateAuthError(status: number, code: string | undefined): string {
  if (code && MESSAGES[code]) return MESSAGES[code];
  if (status >= 500) return INTERNAL;
  return BY_STATUS[status] ?? BY_STATUS[400]!;
}

/** Código estável quando o Better Auth não envia um. */
export function defaultAuthErrorCode(status: number): string {
  if (status === 401) return 'UNAUTHORIZED';
  if (status === 403) return 'FORBIDDEN';
  if (status === 404) return 'NOT_FOUND';
  if (status === 429) return 'RATE_LIMITED';
  if (status >= 500) return 'INTERNAL_ERROR';
  return 'VALIDATION_ERROR';
}

/**
 * Corpo de erro em /api/auth/*: formato do Better Auth (`code`, `message`, lido pelo
 * better-auth/react) + o envelope padrão da API (`error`), ambos com a mesma mensagem pt-BR.
 */
export function authErrorBody(code: string, message: string, details: unknown = null) {
  return { code, message, error: { code, message, details } };
}

/** Mensagens de sucesso do Better Auth exibíveis ao usuário, em pt-BR. */
const SUCCESS_MESSAGES: Record<string, string> = {
  'If this email exists in our system, check your email for the reset link':
    'Se este e-mail estiver cadastrado, você receberá um link para redefinir a senha.',
};

/** Traduz `message` de respostas de sucesso; mensagens desconhecidas são mantidas. */
export function translateAuthSuccessMessage(message: string): string {
  return SUCCESS_MESSAGES[message] ?? message;
}
