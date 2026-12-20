import { afterAll, beforeAll, beforeEach, describe, expect, test } from '@jest/globals';
import jwt from 'jsonwebtoken';
import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';

process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/frigga-lite-auth-test';
process.env.JWT_SECRET = 'test-jwt-secret-at-least-16-chars';
process.env.JWT_EXPIRES_IN = '1d';
process.env.NODE_ENV = 'test';

const { connect, disconnect } = await import('../../src/config/db.js');
const { User } = await import('../../src/models/User.js');
const { default: app } = await import('../../src/app.js');

describe('Auth API', () => {
  let mongoServer;

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await connect(mongoServer.getUri());
    await User.syncIndexes();
  }, 60000);

  afterAll(async () => {
    await disconnect();
    if (mongoServer) {
      await mongoServer.stop();
    }
  });

  beforeEach(async () => {
    await User.deleteMany({});
  });

  test('POST /api/auth/register creates user, hashes password, and returns 201 { user, token }', async () => {
    const res = await request(app).post('/api/auth/register').send({
      name: 'Vanshika',
      email: 'Vanshika@example.com',
      password: 'Password1',
    });

    expect(res.status).toBe(201);
    expect(res.body.token).toBeTruthy();
    expect(res.body.user.email).toBe('vanshika@example.com');
    expect(res.body.user.passwordHash).toBeUndefined();
    expect(res.body.user.__v).toBeUndefined();
  });

  test('POST /api/auth/register returns 400 VALIDATION_ERROR on invalid input', async () => {
    const res = await request(app).post('/api/auth/register').send({
      name: '',
      email: 'not-an-email',
      password: 'short',
    });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(Array.isArray(res.body.error.details)).toBe(true);
    expect(res.body.error.details.length).toBeGreaterThanOrEqual(2);
  });

  test('POST /api/auth/register returns 409 EMAIL_TAKEN on duplicate email', async () => {
    await request(app).post('/api/auth/register').send({
      name: 'First',
      email: 'dup@example.com',
      password: 'Password1',
    });

    const res = await request(app).post('/api/auth/register').send({
      name: 'Second',
      email: 'dup@example.com',
      password: 'Password1',
    });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('EMAIL_TAKEN');
  });

  test('POST /api/auth/login returns 200 { user, token } and uniform 401 INVALID_CREDENTIALS', async () => {
    await request(app).post('/api/auth/register').send({
      name: 'Tester',
      email: 'tester@example.com',
      password: 'Password1',
    });

    const okRes = await request(app).post('/api/auth/login').send({
      email: 'tester@example.com',
      password: 'Password1',
    });
    expect(okRes.status).toBe(200);
    expect(okRes.body.token).toBeTruthy();
    expect(okRes.body.user.passwordHash).toBeUndefined();

    const badEmailRes = await request(app).post('/api/auth/login').send({
      email: 'missing@example.com',
      password: 'Password1',
    });
    const badPassRes = await request(app).post('/api/auth/login').send({
      email: 'tester@example.com',
      password: 'WrongPassword1',
    });

    expect(badEmailRes.status).toBe(401);
    expect(badPassRes.status).toBe(401);
    expect(badEmailRes.body).toEqual(badPassRes.body);
    expect(badEmailRes.body.error.code).toBe('INVALID_CREDENTIALS');
  });

  test('GET /api/auth/me returns user with valid token and 401 UNAUTHORIZED otherwise', async () => {
    const reg = await request(app).post('/api/auth/register').send({
      name: 'Me User',
      email: 'me@example.com',
      password: 'Password1',
    });

    const okRes = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${reg.body.token}`);
    expect(okRes.status).toBe(200);
    expect(okRes.body.user.email).toBe('me@example.com');

    const missingRes = await request(app).get('/api/auth/me');
    const malformedRes = await request(app).get('/api/auth/me').set('Authorization', 'Token abc');
    const expiredToken = jwt.sign({ sub: reg.body.user._id }, process.env.JWT_SECRET, {
      expiresIn: -10,
    });
    const expiredRes = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${expiredToken}`);

    expect(missingRes.status).toBe(401);
    expect(malformedRes.status).toBe(401);
    expect(expiredRes.status).toBe(401);
    expect(missingRes.body).toEqual(malformedRes.body);
    expect(malformedRes.body).toEqual(expiredRes.body);
    expect(missingRes.body.error.code).toBe('UNAUTHORIZED');
  });
});
