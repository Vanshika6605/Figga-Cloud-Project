import { AppError } from '../utils/AppError.js';

/**
 * Validates req[source] against a Zod schema and throws AppError(400, 'VALIDATION_ERROR') on failure.
 * @param {import('zod').ZodTypeAny} schema - Zod schema to validate against.
 * @param {'body'|'query'|'params'} [source='body'] - Request property to validate.
 * @returns {import('express').RequestHandler}
 */
export const validate =
  (schema, source = 'body') =>
  (req, _res, next) => {
    const result = schema.safeParse(req[source]);
    if (!result.success) {
      const details = result.error.issues.map((issue) => ({
        path: issue.path.join('.'),
        message: issue.message,
      }));
      return next(new AppError(400, 'VALIDATION_ERROR', 'Invalid input', details));
    }
    req[source] = result.data;
    return next();
  };
