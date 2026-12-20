import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { User } from '../models/User.js';
import { AppError } from '../utils/AppError.js';

const BCRYPT_ROUNDS = 10;

/**
 * Signs a JWT access token for the given user id.
 * @param {string} userId - User document ID.
 * @returns {string} Signed JWT string.
 */
function signToken(userId) {
  return jwt.sign({ sub: String(userId) }, env.JWT_SECRET, {
    expiresIn: env.JWT_EXPIRES_IN,
  });
}

/**
 * Registers a new user, hashes the password, and issues a JWT.
 * Catches Mongo duplicate-key error 11000 to avoid TOCTOU races.
 * @param {{ name: string, email: string, password: string }} input
 * @returns {Promise<{ user: import('mongoose').Document, token: string }>}
 */
export async function registerUser({ name, email, password }) {
  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);

  let user;
  try {
    user = await User.create({ name, email, passwordHash });
  } catch (err) {
    if (err?.code === 11000) {
      throw new AppError(409, 'EMAIL_TAKEN', 'Email is already registered');
    }
    throw err;
  }

  const token = signToken(user._id);
  return { user, token };
}

/**
 * Authenticates a user by email and password and issues a JWT.
 * Returns the same 401 INVALID_CREDENTIALS error for unknown email or wrong password.
 * @param {{ email: string, password: string }} input
 * @returns {Promise<{ user: Record<string, unknown>, token: string }>}
 */
export async function loginUser({ email, password }) {
  const user = await User.findOne({ email }).select('+passwordHash');

  if (!user) {
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
  }

  const matches = await bcrypt.compare(password, user.passwordHash);
  if (!matches) {
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
  }

  const token = signToken(user._id);
  return { user: user.toJSON(), token };
}
