import { describe, expect, test } from '@jest/globals';
import request from 'supertest';
import app from '../../src/app.js';
import { CheckResult } from '../../src/models/CheckResult.js';
import { Incident } from '../../src/models/Incident.js';
import { authed, createUser } from '../helpers.js';

describe('Services API', () => {
  test('create and list services', async () => {
    const { token } = await createUser();

    const created = await authed(request(app).post('/api/services'), token).send({
      name: 'Core API',
      url: 'https://api.example.com/health',
    });
    expect(created.status).toBe(201);
    expect(created.body.service.name).toBe('Core API');

    const list = await authed(request(app).get('/api/services'), token);
    expect(list.status).toBe(200);
    expect(list.body.services).toHaveLength(1);
  });

  test('rejects invalid URL (400), unsafe URL (400 UNSAFE_URL), duplicate name (409), and 11th service (400)', async () => {
    const { token } = await createUser();

    const invalidUrl = await authed(request(app).post('/api/services'), token).send({
      name: 'Bad',
      url: 'not-a-url',
    });
    expect(invalidUrl.status).toBe(400);

    const unsafeUrl = await authed(request(app).post('/api/services'), token).send({
      name: 'Meta',
      url: 'http://169.254.169.254/latest/meta-data/',
    });
    expect(unsafeUrl.status).toBe(400);
    expect(unsafeUrl.body.error.code).toBe('UNSAFE_URL');

    // Create Svc 1 first, then test duplicate name before hitting the 10-service limit
    const first = await authed(request(app).post('/api/services'), token).send({
      name: 'Svc 1',
      url: 'https://svc1.example.com',
    });
    expect(first.status).toBe(201);

    const dupSvc1 = await authed(request(app).post('/api/services'), token).send({
      name: 'Svc 1',
      url: 'https://dup.example.com',
    });
    expect(dupSvc1.status).toBe(409);
    expect(dupSvc1.body.error.code).toBe('SERVICE_EXISTS');

    for (let i = 2; i <= 10; i += 1) {
      const res = await authed(request(app).post('/api/services'), token).send({
        name: `Svc ${i}`,
        url: `https://svc${i}.example.com`,
      });
      expect(res.status).toBe(201);
    }

    const eleventh = await authed(request(app).post('/api/services'), token).send({
      name: 'Svc 11',
      url: 'https://svc11.example.com',
    });
    expect(eleventh.status).toBe(400);
    expect(eleventh.body.error.code).toBe('SERVICE_LIMIT');
  });

  test('simulate-outage, checks history, and PATCH url/isActive branches', async () => {
    const owner = await createUser();
    const created = await authed(request(app).post('/api/services'), owner.token).send({
      name: 'Payments',
      url: 'https://pay.example.com',
    });
    const serviceId = created.body.service._id;

    const sim = await authed(
      request(app).post(`/api/services/${serviceId}/simulate-outage`),
      owner.token
    ).send({ enabled: true });
    expect(sim.status).toBe(200);
    expect(sim.body.service.simulateOutage).toBe(true);

    const patchUnsafe = await authed(
      request(app).patch(`/api/services/${serviceId}`),
      owner.token
    ).send({ url: 'http://127.0.0.1:8080' });
    expect(patchUnsafe.status).toBe(400);
    expect(patchUnsafe.body.error.code).toBe('UNSAFE_URL');

    const patchSafe = await authed(
      request(app).patch(`/api/services/${serviceId}`),
      owner.token
    ).send({ url: 'https://pay-v2.example.com', isActive: false });
    expect(patchSafe.status).toBe(200);
    expect(patchSafe.body.service.isActive).toBe(false);

    await CheckResult.create({
      serviceId,
      ok: true,
      statusCode: 200,
      latencyMs: 42,
      ts: new Date('2026-12-20T06:00:00Z'),
    });
    const checksRes = await authed(
      request(app).get(`/api/services/${serviceId}/checks?limit=10`),
      owner.token
    );
    expect(checksRes.status).toBe(200);
    expect(checksRes.body.checks).toHaveLength(1);

    await authed(request(app).post('/api/services'), owner.token).send({
      name: 'Other',
      url: 'https://other.example.com',
    });
    const patchDup = await authed(
      request(app).patch(`/api/services/${serviceId}`),
      owner.token
    ).send({ name: 'Other' });
    expect(patchDup.status).toBe(409);

    const missingId = '64b000000000000000000099';
    expect(
      (
        await authed(request(app).post(`/api/services/${missingId}/simulate-outage`), owner.token).send({
          enabled: false,
        })
      ).status
    ).toBe(404);
  });

  test('patch rejects unknown field (400), foreign user gets 404, and delete removes checks and resolves active incidents', async () => {
    const ownerA = await createUser();
    const ownerB = await createUser();

    const created = await authed(request(app).post('/api/services'), ownerA.token).send({
      name: 'Worker',
      url: 'https://worker.example.com',
    });
    const serviceId = created.body.service._id;

    const unknownField = await authed(
      request(app).patch(`/api/services/${serviceId}`),
      ownerA.token
    ).send({ extraField: 'nope' });
    expect(unknownField.status).toBe(400);

    const foreignChecks = await authed(
      request(app).get(`/api/services/${serviceId}/checks`),
      ownerB.token
    );
    const foreignPatch = await authed(
      request(app).patch(`/api/services/${serviceId}`),
      ownerB.token
    ).send({ name: 'Steal' });
    const foreignDelete = await authed(
      request(app).delete(`/api/services/${serviceId}`),
      ownerB.token
    );
    expect(foreignChecks.status).toBe(404);
    expect(foreignPatch.status).toBe(404);
    expect(foreignDelete.status).toBe(404);

    await CheckResult.create({
      serviceId,
      ok: true,
      statusCode: 200,
      latencyMs: 55,
      ts: new Date('2026-12-20T06:00:00Z'),
    });
    const incident = await Incident.create({
      ownerId: ownerA.user._id,
      serviceId,
      type: 'SERVICE_DOWN',
      severity: 'HIGH',
      dedupKey: `SERVICE_DOWN:${serviceId}`,
      title: 'Worker down',
    });

    const del = await authed(request(app).delete(`/api/services/${serviceId}`), ownerA.token);
    expect(del.status).toBe(204);
    expect(await CheckResult.countDocuments({ serviceId })).toBe(0);

    const resolvedIncident = await Incident.findById(incident._id);
    expect(resolvedIncident.status).toBe('RESOLVED');
    expect(resolvedIncident.active).toBe(false);
    expect(resolvedIncident.resolvedBy).toBe('AUTO');
  });
});
