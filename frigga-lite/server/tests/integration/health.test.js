import { describe, expect, test } from '@jest/globals';
import request from 'supertest';

process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/frigga-lite-test';
process.env.JWT_SECRET = 'test-jwt-secret-at-least-16-chars';
process.env.NODE_ENV = 'test';

const { default: app } = await import('../../src/app.js');

describe('Server foundation', () => {
  test('GET /health returns status ok and uptime', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(typeof res.body.uptime).toBe('number');
  });

  test('unknown route returns 404 with standard error envelope', async () => {
    const res = await request(app).get('/does-not-exist');
    expect(res.status).toBe(404);
    expect(res.body).toEqual({
      error: {
        code: 'NOT_FOUND',
        message: 'Route not found: GET /does-not-exist',
        details: null,
      },
    });
  });

  test('malformed JSON body returns 400 INVALID_JSON', async () => {
    const res = await request(app)
      .post('/health')
      .set('Content-Type', 'application/json')
      .send('{"broken":');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_JSON');
  });
});
