export type AppErrorCode =
  | 'VALIDATION_ERROR'
  | 'TIMEOUT'
  | 'CORS_BLOCKED'
  | 'RATE_LIMIT'
  | 'OFFLINE'
  | 'PEER_DENIED'
  | 'PROVIDER_AUTH_ERROR'
  | 'UNSUPPORTED_CAPABILITY';

export class AppError extends Error {
  public readonly code: AppErrorCode;
  public readonly details: string[];

  constructor(code: AppErrorCode, message: string, details: string[] = []) {
    super(message);
    this.name = 'AppError';
    this.code = code;
    this.details = details;
  }
}

export function isAppError(value: unknown): value is AppError {
  return value instanceof AppError;
}

export function toAppError(value: unknown, fallbackMessage = 'Unexpected error occurred.'): AppError {
  if (isAppError(value)) {
    return value;
  }
  if (value instanceof Error) {
    if (value.name === 'AbortError') {
      return new AppError('TIMEOUT', 'The request timed out before receiving a response.');
    }
    return new AppError('VALIDATION_ERROR', value.message || fallbackMessage);
  }
  return new AppError('VALIDATION_ERROR', fallbackMessage);
}
