import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { User } from '../models/User.js';
import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { logger } from '../utils/logger.js';

const PUBLIC_AUTH_ERROR_MSG = 'Authentication required';

/**
 * Authenticates requests using an Authorization: Bearer <token> header and sets req.user.
 * Logs the underlying failure reason while returning a uniform 401 UNAUTHORIZED error.
 */
export const requireAuth = asyncHandler(async (req, _res, next) => {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    logger.warn('Auth failed: missing or malformed Authorization header', { path: req.originalUrl });
    throw new AppError(401, 'UNAUTHORIZED', PUBLIC_AUTH_ERROR_MSG);
  }

  const token = header.slice(7).trim();
  if (!token) {
    logger.warn('Auth failed: empty bearer token', { path: req.originalUrl });
    throw new AppError(401, 'UNAUTHORIZED', PUBLIC_AUTH_ERROR_MSG);
  }

  let payload;
  try {
    payload = jwt.verify(token, env.JWT_SECRET);
  } catch (err) {
    logger.warn('Auth failed: JWT verification error', {
      path: req.originalUrl,
      reason: err.message,
    });
    throw new AppError(401, 'UNAUTHORIZED', PUBLIC_AUTH_ERROR_MSG);
  }

  const user = await User.findById(payload.sub);
  if (!user) {
    logger.warn('Auth failed: user not found for token subject', {
      path: req.originalUrl,
      sub: payload.sub,
    });
    throw new AppError(401, 'UNAUTHORIZED', PUBLIC_AUTH_ERROR_MSG);
  }

  req.user = user;
  next();
});
