/**
 * Operational error with an HTTP status + machine code. Anything thrown that is
 * NOT an AppError is treated as an unexpected 500 by the error middleware.
 */
export class AppError extends Error {
  readonly statusCode: number;
  readonly code: string;
  readonly details?: unknown;

  constructor(statusCode: number, message: string, code = 'ERROR', details?: unknown) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    Error.captureStackTrace?.(this, AppError);
  }
}

export const BadRequest = (message = 'Bad request', details?: unknown) =>
  new AppError(400, message, 'BAD_REQUEST', details);
export const Unauthorized = (message = 'Unauthorized') => new AppError(401, message, 'UNAUTHORIZED');
export const Forbidden = (message = 'Forbidden') => new AppError(403, message, 'FORBIDDEN');
export const NotFound = (message = 'Not found') => new AppError(404, message, 'NOT_FOUND');
export const Conflict = (message = 'Conflict') => new AppError(409, message, 'CONFLICT');
export const UnprocessableEntity = (message = 'Validation failed', details?: unknown) =>
  new AppError(422, message, 'VALIDATION_FAILED', details);
