import { describe, expect, test } from '@jest/globals';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import app from '../../src/app.js';
import { authed, createUser } from '../helpers.js';

describe('Auth API', () => {
  test('register succeeds (201) and omits passwordHash', async () => {
    const res = await request(app).post('/api/auth/register').send({
      name: 'Alice',
      email: 'Alice@example.com',
      password: 'Password1',
    });

    expect(res.status).toBe(201);
    expect(res.body.token).toBeTruthy();
    expect(res.body.user.email).toBe('alice@example.com');
    expect(res.body.user.passwordHash).toBeUndefined();
  });

  test('duplicate email returns 409 EMAIL_TAKEN', async () => {
    await createUser({ email: 'dup@example.com' });

    const res = await request(app).post('/api/auth/register').send({
      name: 'Bob',
      email: 'dup@example.com',
      password: 'Password1',
    });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('EMAIL_TAKEN');
  });

  test('weak password returns 400 VALIDATION_ERROR with details', async () => {
    const res = await request(app).post('/api/auth/register').send({
      name: 'Alice',
      email: 'weak@example.com',
      password: 'abc',
    });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(Array.isArray(res.body.error.details)).toBe(true);
    expect(res.body.error.details.length).toBeGreaterThan(0);
  });

  test('login succeeds and wrong password or unknown email return identical 401', async () => {
    await createUser({ email: 'login@example.com', password: 'Password1' });

    const ok = await request(app).post('/api/auth/login').send({
      email: 'login@example.com',
      password: 'Password1',
    });
    expect(ok.status).toBe(200);
    expect(ok.body.token).toBeTruthy();

    const wrongPass = await request(app).post('/api/auth/login').send({
      email: 'login@example.com',
      password: 'WrongPassword1',
    });
    const unknownEmail = await request(app).post('/api/auth/login').send({
      email: 'unknown@example.com',
      password: 'Password1',
    });

    expect(wrongPass.status).toBe(401);
    expect(unknownEmail.status).toBe(401);
    expect(wrongPass.body).toEqual(unknownEmail.body);
    expect(wrongPass.body.error.code).toBe('INVALID_CREDENTIALS');
  });

  test('missing, malformed, and expired tokens return 401 UNAUTHORIZED', async () => {
    const { user, token } = await createUser();

    const valid = await authed(request(app).get('/api/auth/me'), token);
    expect(valid.status).toBe(200);
    expect(valid.body.user.email).toBe(user.email);

    const missing = await request(app).get('/api/auth/me');
    const malformed = await request(app).get('/api/auth/me').set('Authorization', 'Basic xyz');
    const expiredToken = jwt.sign({ sub: user._id }, process.env.JWT_SECRET, { expiresIn: -10 });
    const expired = await authed(request(app).get('/api/auth/me'), expiredToken);

    expect(missing.status).toBe(401);
    expect(malformed.status).toBe(401);
    expect(expired.status).toBe(401);
    expect(missing.body.error.code).toBe('UNAUTHORIZED');
    expect(malformed.body.error.code).toBe('UNAUTHORIZED');
    expect(expired.body.error.code).toBe('UNAUTHORIZED');
  });
});
