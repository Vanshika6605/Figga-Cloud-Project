import request from 'supertest';
import app from '../src/app.js';

let userCounter = 0;

/**
 * Registers a new user via POST /api/auth/register and returns { user, token }.
 * @param {Partial<{ name: string, email: string, password: string }>} [overrides]
 * @returns {Promise<{ user: Record<string, unknown>, token: string }>}
 */
export async function createUser(overrides = {}) {
  userCounter += 1;
  const payload = {
    name: overrides.name ?? `User ${userCounter}`,
    email: overrides.email ?? `user${userCounter}@example.com`,
    password: overrides.password ?? 'Password1',
  };
  const res = await request(app).post('/api/auth/register').send(payload);
  return { user: res.body.user, token: res.body.token };
}

/**
 * Attaches an Authorization: Bearer <token> header to a Supertest request.
 * @param {import('supertest').Test} req - Supertest request instance.
 * @param {string} token - JWT bearer token.
 * @returns {import('supertest').Test}
 */
export function authed(req, token) {
  return req.set('Authorization', `Bearer ${token}`);
}
