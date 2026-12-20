import { afterAll, beforeAll, beforeEach, describe, expect, test } from '@jest/globals';
import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';

process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/frigga-lite-incidents-test';
process.env.JWT_SECRET = 'test-jwt-secret-at-least-16-chars';
process.env.NODE_ENV = 'test';

const { connect, disconnect } = await import('../../src/config/db.js');
const { User } = await import('../../src/models/User.js');
const { Service } = await import('../../src/models/Service.js');
const { Incident } = await import('../../src/models/Incident.js');
const { applyActions, openIncident } = await import('../../src/services/incidentEngine.js');
const { default: app } = await import('../../src/app.js');

async function createAuthUser(email) {
  const res = await request(app).post('/api/auth/register').send({
    name: 'SRE',
    email,
    password: 'Password1',
  });
  return { user: res.body.user, token: res.body.token };
}

describe('Incident engine and Incidents API', () => {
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
    await Promise.all([User.deleteMany({}), Service.deleteMany({}), Incident.deleteMany({})]);
  });

  test('5 concurrent openIncident calls create exactly 1 incident and escalate on higher severity', async () => {
    const owner = await createAuthUser('dedup@example.com');
    const svc = await Service.create({
      owner: owner.user._id,
      name: 'Auth API',
      url: 'https://auth.example.com',
    });

    const now = new Date('2026-12-20T06:00:00Z');
    const results = await Promise.all(
      Array.from({ length: 5 }, () =>
        openIncident({
          ownerId: owner.user._id,
          serviceId: svc._id,
          type: 'SERVICE_DOWN',
          severity: 'HIGH',
          dedupKey: `SERVICE_DOWN:${svc._id}`,
          title: 'Auth API is down',
          now,
        })
      )
    );

    const createdCount = results.filter((r) => r.created).length;
    expect(createdCount).toBe(1);
    expect(await Incident.countDocuments({ ownerId: owner.user._id })).toBe(1);

    const escalated = await openIncident({
      ownerId: owner.user._id,
      serviceId: svc._id,
      type: 'SERVICE_DOWN',
      severity: 'CRITICAL',
      dedupKey: `SERVICE_DOWN:${svc._id}`,
      title: 'Auth API is down',
      now: new Date('2026-12-20T06:03:00Z'),
    });

    expect(escalated.created).toBe(false);
    expect(escalated.incident.severity).toBe('CRITICAL');
    expect(escalated.incident.timeline.at(-1).event).toBe('ESCALATED');
  });

  test('applyActions opens and resolves incidents and returns counts', async () => {
    const owner = await createAuthUser('actions@example.com');
    const svc = await Service.create({
      owner: owner.user._id,
      name: 'Billing',
      url: 'https://billing.example.com',
    });

    const openCounts = await applyActions(
      svc,
      [
        {
          type: 'OPEN_INCIDENT',
          incidentType: 'SERVICE_DOWN',
          severity: 'HIGH',
          dedupKey: `SERVICE_DOWN:${svc._id}`,
          title: 'Billing is down',
          evidence: { failures: 2 },
        },
      ],
      new Date('2026-12-20T06:00:00Z')
    );
    expect(openCounts).toEqual({ opened: 1, resolved: 0 });

    const resolveCounts = await applyActions(
      svc,
      [
        {
          type: 'RESOLVE_INCIDENT',
          incidentType: 'SERVICE_DOWN',
          dedupKey: `SERVICE_DOWN:${svc._id}`,
          note: 'Recovered: 2 consecutive successful checks',
        },
      ],
      new Date('2026-12-20T06:01:00Z')
    );
    expect(resolveCounts).toEqual({ opened: 0, resolved: 1 });
  });

  test('GET, acknowledge, resolve, 404 foreign id, 409 double resolve, and isActive=false auto-resolve', async () => {
    const ownerA = await createAuthUser('inc-a@example.com');
    const ownerB = await createAuthUser('inc-b@example.com');

    const svcRes = await request(app)
      .post('/api/services')
      .set('Authorization', `Bearer ${ownerA.token}`)
      .send({ name: 'Gateway', url: 'https://gateway.example.com' });
    const serviceId = svcRes.body.service._id;

    const { incident } = await openIncident({
      ownerId: ownerA.user._id,
      serviceId,
      type: 'SERVICE_DOWN',
      severity: 'HIGH',
      dedupKey: `SERVICE_DOWN:${serviceId}`,
      title: 'Gateway down',
    });

    const listRes = await request(app)
      .get('/api/incidents?status=OPEN&type=&page=1&limit=20')
      .set('Authorization', `Bearer ${ownerA.token}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.total).toBe(1);
    expect(listRes.body.items).toHaveLength(1);

    const getRes = await request(app)
      .get(`/api/incidents/${incident._id}`)
      .set('Authorization', `Bearer ${ownerA.token}`);
    expect(getRes.status).toBe(200);
    expect(getRes.body.incident.timeline).toHaveLength(1);

    const foreignRes = await request(app)
      .patch(`/api/incidents/${incident._id}/acknowledge`)
      .set('Authorization', `Bearer ${ownerB.token}`);
    expect(foreignRes.status).toBe(404);

    const ackRes = await request(app)
      .patch(`/api/incidents/${incident._id}/acknowledge`)
      .set('Authorization', `Bearer ${ownerA.token}`);
    expect(ackRes.status).toBe(200);
    expect(ackRes.body.incident.status).toBe('ACKNOWLEDGED');

    const resolveRes = await request(app)
      .patch(`/api/incidents/${incident._id}/resolve`)
      .set('Authorization', `Bearer ${ownerA.token}`);
    expect(resolveRes.status).toBe(200);
    expect(resolveRes.body.incident.status).toBe('RESOLVED');
    expect(resolveRes.body.incident.active).toBe(false);

    const doubleResolve = await request(app)
      .patch(`/api/incidents/${incident._id}/resolve`)
      .set('Authorization', `Bearer ${ownerA.token}`);
    expect(doubleResolve.status).toBe(409);
    expect(doubleResolve.body.error.code).toBe('INVALID_TRANSITION');

    // Open a new incident and verify PATCH isActive: false auto-resolves it
    const { incident: second } = await openIncident({
      ownerId: ownerA.user._id,
      serviceId,
      type: 'HIGH_LATENCY',
      severity: 'MEDIUM',
      dedupKey: `HIGH_LATENCY:${serviceId}`,
      title: 'Gateway slow',
    });

    const deactivate = await request(app)
      .patch(`/api/services/${serviceId}`)
      .set('Authorization', `Bearer ${ownerA.token}`)
      .send({ isActive: false });
    expect(deactivate.status).toBe(200);

    const afterDeactivate = await Incident.findById(second._id);
    expect(afterDeactivate.status).toBe('RESOLVED');
    expect(afterDeactivate.active).toBe(false);
    expect(afterDeactivate.resolvedBy).toBe('AUTO');
    expect(afterDeactivate.timeline.at(-1).note).toBe('Service set inactive');
  });
});
