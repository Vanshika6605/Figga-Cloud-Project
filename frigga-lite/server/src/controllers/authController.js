import { asyncHandler } from '../utils/asyncHandler.js';
import { loginUser, registerUser } from '../services/authService.js';

/**
 * Handles POST /api/auth/register.
 */
export const register = asyncHandler(async (req, res) => {
  const result = await registerUser(req.body);
  res.status(201).json(result);
});

/**
 * Handles POST /api/auth/login.
 */
export const login = asyncHandler(async (req, res) => {
  const result = await loginUser(req.body);
  res.status(200).json(result);
});

/**
 * Handles GET /api/auth/me.
 */
export const me = asyncHandler(async (req, res) => {
  res.status(200).json({ user: req.user });
});
