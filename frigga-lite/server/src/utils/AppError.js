/**
 * Operational application error with HTTP status, machine-readable code, and optional details.
 */
export class AppError extends Error {
  /**
   * @param {number} statusCode - HTTP status code.
   * @param {string} code - Machine-readable error code.
   * @param {string} message - Human-readable error message.
   * @param {unknown} [details=null] - Optional structured error details.
   */
  constructor(statusCode, code, message, details = null) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    this.isOperational = true;
    Error.captureStackTrace?.(this, this.constructor);
  }
}
