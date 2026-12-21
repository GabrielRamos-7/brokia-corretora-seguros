// Mensagens pt-BR para os códigos de erro do Better Auth (PRD: toda mensagem ao usuário em pt-BR).
// O `code` original é mantido, para o frontend (lib/auth-errors.ts) decidir o que fazer.

const MESSAGES: Record<string, string> = {
  INVALID_EMAIL_OR_PASSWORD: 'Invalid email or password.',
  INVALID_EMAIL: 'Invalid email.',
  INVALID_PASSWORD: 'Incorrect password.',
  EMAIL_NOT_VERIFIED: 'Verify your email before signing in. We sent a new link to your inbox.',
  PASSWORD_TOO_SHORT: 'Password must be at least 10 characters.',
  PASSWORD_TOO_LONG: 'Password must be at most 128 characters.',
  INVALID_TOKEN: 'Invalid or expired link. Request a new one.',
  TOKEN_EXPIRED: 'Expired link. Request a new one.',
  USER_NOT_FOUND: 'User not found.',
  USER_ALREADY_EXISTS: 'An account with this email already exists.',
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: 'An account with this email already exists.',
  CREDENTIAL_ACCOUNT_NOT_FOUND: 'Account has no password set.',
  SESSION_EXPIRED: 'Session expired. Sign in again.',
  SESSION_NOT_FRESH: 'For security, sign in again to continue.',
  FAILED_TO_GET_SESSION: 'Could not validate the session. Sign in again.',
  FAILED_TO_CREATE_SESSION: 'Could not start the session. Try again.',
  FAILED_TO_UPDATE_USER: 'Could not update the user. Try again.',
  EMAIL_ALREADY_VERIFIED: 'This email is already verified.',
  EMAIL_CAN_NOT_BE_UPDATED: 'The email cannot be changed.',
  CHANGE_EMAIL_DISABLED: 'Changing the email is disabled.',
  VERIFICATION_EMAIL_NOT_ENABLED: 'Email verification is not available.',
  INVALID_ORIGIN: 'Request origin not allowed.',
  MISSING_OR_NULL_ORIGIN: 'Request origin missing.',
  CROSS_SITE_NAVIGATION_LOGIN_BLOCKED: 'Sign-in blocked for security. Open Brokia directly.',
  INVALID_CALLBACK_URL: 'Invalid callback URL.',
  INVALID_REDIRECT_URL: 'Invalid redirect URL.',
  INVALID_ERROR_CALLBACK_URL: 'Invalid callback URL.',
  INVALID_NEW_USER_CALLBACK_URL: 'Invalid callback URL.',
  CALLBACK_URL_REQUIRED: 'Callback URL is required.',
  VALIDATION_ERROR: 'Invalid data.',
  MISSING_FIELD: 'Fill in the required fields.',
  FIELD_NOT_ALLOWED: 'Field not allowed.',
  BODY_MUST_BE_AN_OBJECT: 'Invalid data.',
  BANNED_USER: 'User is blocked. Contact support.',
  ORGANIZATION_NOT_FOUND: 'Brokerage not found.',
  USER_IS_NOT_A_MEMBER_OF_THE_ORGANIZATION: 'You are not part of this brokerage.',
  NO_ACTIVE_ORGANIZATION: 'Select a brokerage to continue.',
  MEMBER_NOT_FOUND: 'Member not found.',
  UNAUTHORIZED: 'Sign in to continue.',
  FORBIDDEN: 'You do not have permission for this action.',
  NOT_FOUND: 'Route not found.',
};

const BY_STATUS: Record<number, string> = {
  400: 'Invalid data.',
  401: 'Sign in to continue.',
  403: 'You do not have permission for this action.',
  404: 'Route not found.',
  405: 'Method not allowed.',
  415: 'Unsupported content type.',
  429: 'Too many requests. Try again shortly.',
};

const INTERNAL = 'Internal error. Try again; if it persists, contact support.';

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
    'If this email is registered, you will receive a link to reset your password.',
};

/** Traduz `message` de respostas de sucesso; mensagens desconhecidas são mantidas. */
export function translateAuthSuccessMessage(message: string): string {
  return SUCCESS_MESSAGES[message] ?? message;
}
