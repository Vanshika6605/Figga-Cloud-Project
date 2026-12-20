import { AppError } from '../utils/AppError.js';

/**
 * Validates req[source] against a Zod schema.
 */
export const validate = (schema, source = 'body') => (req, _res, next) => {
  const result = schema.safeParse(req[source]);
  if (!result.success) {
    const details = result.error.issues.map((issue) => ({
      path: issue.path.join('.'),
      message: issue.message,
    }));
    return next(new AppError('Validation failed', 400, 'VALIDATION_ERROR', details));
  }
  req[source] = result.data;
  return next();
};
