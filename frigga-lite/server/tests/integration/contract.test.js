import { describe, expect, test } from '@jest/globals';
import request from 'supertest';
import app from '../../src/app.js';
import { authed, createUser } from '../helpers.js';

describe('API error contract', () => {
  test('every error response matches { error: { code, message } }', async () => {
    const { token } = await createUser();

    const failingResponses = await Promise.all([
      request(app).get('/api/services'),
      request(app).get('/does-not-exist'),
      request(app).post('/api/auth/register').send({ name: '', email: 'bad', password: '123' }),
      request(app).post('/api/auth/login').set('Content-Type', 'application/json').send('{bad'),
      authed(request(app).patch('/api/services/not-an-id'), token).send({ name: 'X' }),
      authed(request(app).get('/api/incidents/64b000000000000000000001'), token),
    ]);

    for (const res of failingResponses) {
      expect(res.status).toBeGreaterThanOrEqual(400);
      expect(res.body).toHaveProperty('error');
      expect(typeof res.body.error.code).toBe('string');
      expect(typeof res.body.error.message).toBe('string');
    }
  });
});
