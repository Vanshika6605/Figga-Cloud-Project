import { afterAll, beforeAll, beforeEach, describe, expect, test } from '@jest/globals';
import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';

process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/frigga-lite-services-test';
process.env.JWT_SECRET = 'test-jwt-secret-at-least-16-chars';
process.env.NODE_ENV = 'test';

const { connect, disconnect } = await import('../../src/config/db.js');
const { User } = await import('../../src/models/User.js');
const { Service } = await import('../../src/models/Service.js');
const { CheckResult } = await import('../../src/models/CheckResult.js');
const { Incident } = await import('../../src/models/Incident.js');
const { default: app } = await import('../../src/app.js');

async function createAuthUser(email) {
  const res = await request(app).post('/api/auth/register').send({
    name: 'Tester',
    email,
    password: 'Password1',
  });
  return { user: res.body.user, token: res.body.token };
}

describe('Services API', () => {
  let mongoServer;

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await connect(mongoServer.getUri());
    await Promise.all([User.syncIndexes(), Service.syncIndexes(), Incident.syncIndexes()]);
  }, 60000);

  afterAll(async () => {
    await disconnect();
    if (mongoServer) {
      await mongoServer.stop();
    }
  });

  beforeEach(async () => {
    await Promise.all([
      User.deleteMany({}),
      Service.deleteMany({}),
      CheckResult.deleteMany({}),
      Incident.deleteMany({}),
    ]);
  });

  test('CRUD lifecycle, duplicate name 409, strict PATCH, and 404 for foreign id', async () => {
    const ownerA = await createAuthUser('ownera@example.com');
    const ownerB = await createAuthUser('ownerb@example.com');

    const created = await request(app)
      .post('/api/services')
      .set('Authorization', `Bearer ${ownerA.token}`)
      .send({ name: 'Core API', url: 'https://api.example.com/health' });

    expect(created.status).toBe(201);
    expect(created.body.service.name).toBe('Core API');
    const serviceId = created.body.service._id;

    const dup = await request(app)
      .post('/api/services')
      .set('Authorization', `Bearer ${ownerA.token}`)
      .send({ name: 'Core API', url: 'https://api.example.com/v2' });
    expect(dup.status).toBe(409);
    expect(dup.body.error.code).toBe('SERVICE_EXISTS');

    const list = await request(app)
      .get('/api/services')
      .set('Authorization', `Bearer ${ownerA.token}`);
    expect(list.status).toBe(200);
    expect(list.body.services).toHaveLength(1);

    const strictFail = await request(app)
      .patch(`/api/services/${serviceId}`)
      .set('Authorization', `Bearer ${ownerA.token}`)
      .send({ unknownField: true });
    expect(strictFail.status).toBe(400);
    expect(strictFail.body.error.code).toBe('VALIDATION_ERROR');

    const foreignPatch = await request(app)
      .patch(`/api/services/${serviceId}`)
      .set('Authorization', `Bearer ${ownerB.token}`)
      .send({ name: 'Hacked' });
    expect(foreignPatch.status).toBe(404);

    const validPatch = await request(app)
      .patch(`/api/services/${serviceId}`)
      .set('Authorization', `Bearer ${ownerA.token}`)
      .send({ latencyThresholdMs: 1200, isActive: false });
    expect(validPatch.status).toBe(200);
    expect(validPatch.body.service.latencyThresholdMs).toBe(1200);
    expect(validPatch.body.service.isActive).toBe(false);
  });

  test('enforces SSRF guard (400 UNSAFE_URL), 10-service limit (400 SERVICE_LIMIT), and ObjectId check', async () => {
    const owner = await createAuthUser('limit@example.com');

    const unsafe = await request(app)
      .post('/api/services')
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ name: 'Local', url: 'http://169.254.169.254/latest/meta-data/' });
    expect(unsafe.status).toBe(400);
    expect(unsafe.body.error.code).toBe('UNSAFE_URL');

    const badId = await request(app)
      .patch('/api/services/not-an-object-id')
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ name: 'Nope' });
    expect(badId.status).toBe(400);
    expect(badId.body.error.code).toBe('INVALID_ID');

    for (let i = 1; i <= 10; i += 1) {
      const res = await request(app)
        .post('/api/services')
        .set('Authorization', `Bearer ${owner.token}`)
        .send({ name: `Service ${i}`, url: `https://svc${i}.example.com` });
      expect(res.status).toBe(201);
    }

    const eleventh = await request(app)
      .post('/api/services')
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ name: 'Service 11', url: 'https://svc11.example.com' });
    expect(eleventh.status).toBe(400);
    expect(eleventh.body.error.code).toBe('SERVICE_LIMIT');
  });

  test('simulate-outage, checks history, and delete resolves active incidents', async () => {
    const owner = await createAuthUser('ops@example.com');

    const created = await request(app)
      .post('/api/services')
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ name: 'Worker', url: 'https://worker.example.com/health' });
    const serviceId = created.body.service._id;

    const sim = await request(app)
      .post(`/api/services/${serviceId}/simulate-outage`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ enabled: true });
    expect(sim.status).toBe(200);
    expect(sim.body.service.simulateOutage).toBe(true);

    await CheckResult.create([
      { serviceId, ok: true, statusCode: 200, latencyMs: 120, ts: new Date('2026-01-01T00:00:00Z') },
      { serviceId, ok: false, statusCode: 503, latencyMs: 300, ts: new Date('2026-01-01T00:01:00Z') },
    ]);

    const checksRes = await request(app)
      .get(`/api/services/${serviceId}/checks?limit=1`)
      .set('Authorization', `Bearer ${owner.token}`);
    expect(checksRes.status).toBe(200);
    expect(checksRes.body.checks).toHaveLength(1);
    expect(checksRes.body.checks[0].statusCode).toBe(503);

    const incident = await Incident.create({
      ownerId: owner.user._id,
      serviceId,
      type: 'SERVICE_DOWN',
      severity: 'HIGH',
      dedupKey: `SERVICE_DOWN:${serviceId}`,
      title: 'Worker down',
    });

    const del = await request(app)
      .delete(`/api/services/${serviceId}`)
      .set('Authorization', `Bearer ${owner.token}`);
    expect(del.status).toBe(204);

    const remainingChecks = await CheckResult.countDocuments({ serviceId });
    expect(remainingChecks).toBe(0);

    const updatedIncident = await Incident.findById(incident._id);
    expect(updatedIncident.status).toBe('RESOLVED');
    expect(updatedIncident.active).toBe(false);
    expect(updatedIncident.resolvedBy).toBe('AUTO');
    expect(updatedIncident.timeline.at(-1).note).toBe('Service deleted');
  });
});
