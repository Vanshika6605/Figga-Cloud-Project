import { describe, expect, test } from '@jest/globals';
import request from 'supertest';
import app from '../../src/app.js';
import { Incident } from '../../src/models/Incident.js';
import { Service } from '../../src/models/Service.js';
import { applyActions, openIncident, resolveByDedupKey } from '../../src/services/incidentEngine.js';
import { authed, createUser } from '../helpers.js';

describe('Incidents API', () => {
  test('acknowledge and resolve flow, double resolve 409, and acknowledge after resolve 409', async () => {
    const owner = await createUser();
    const svc = await Service.create({
      owner: owner.user._id,
      name: 'API',
      url: 'https://api.example.com',
    });

    const { incident } = await openIncident({
      ownerId: owner.user._id,
      serviceId: svc._id,
      type: 'SERVICE_DOWN',
      severity: 'HIGH',
      dedupKey: `SERVICE_DOWN:${svc._id}`,
      title: 'API down',
      now: new Date('2026-12-20T06:00:00Z'),
    });

    const ack = await authed(
      request(app).patch(`/api/incidents/${incident._id}/acknowledge`),
      owner.token
    );
    expect(ack.status).toBe(200);
    expect(ack.body.incident.status).toBe('ACKNOWLEDGED');

    const res = await authed(
      request(app).patch(`/api/incidents/${incident._id}/resolve`),
      owner.token
    );
    expect(res.status).toBe(200);
    expect(res.body.incident.status).toBe('RESOLVED');
    expect(res.body.incident.active).toBe(false);

    const doubleResolve = await authed(
      request(app).patch(`/api/incidents/${incident._id}/resolve`),
      owner.token
    );
    expect(doubleResolve.status).toBe(409);

    const ackAfterResolve = await authed(
      request(app).patch(`/api/incidents/${incident._id}/acknowledge`),
      owner.token
    );
    expect(ackAfterResolve.status).toBe(409);
  });

  test('list filters by status and type, paginates, and returns 404 for another user', async () => {
    const ownerA = await createUser();
    const ownerB = await createUser();
    const svc = await Service.create({
      owner: ownerA.user._id,
      name: 'Web',
      url: 'https://web.example.com',
    });

    await openIncident({
      ownerId: ownerA.user._id,
      serviceId: svc._id,
      type: 'SERVICE_DOWN',
      severity: 'HIGH',
      dedupKey: `SERVICE_DOWN:${svc._id}`,
      title: 'Web down',
      now: new Date('2026-12-20T06:00:00Z'),
    });
    const { incident: latInc } = await openIncident({
      ownerId: ownerA.user._id,
      serviceId: svc._id,
      type: 'HIGH_LATENCY',
      severity: 'MEDIUM',
      dedupKey: `HIGH_LATENCY:${svc._id}`,
      title: 'Web slow',
      now: new Date('2026-12-20T06:05:00Z'),
    });

    const filtered = await authed(
      request(app).get('/api/incidents?status=OPEN&type=HIGH_LATENCY&page=1&limit=1'),
      ownerA.token
    );
    expect(filtered.status).toBe(200);
    expect(filtered.body.total).toBe(1);
    expect(filtered.body.items[0]._id).toBe(String(latInc._id));

    const foreignGet = await authed(request(app).get(`/api/incidents/${latInc._id}`), ownerB.token);
    expect(foreignGet.status).toBe(404);
  });

  test('severity escalates HIGH -> CRITICAL without a second incident, and 5 concurrent opens create 1', async () => {
    const owner = await createUser();
    const svc = await Service.create({
      owner: owner.user._id,
      name: 'Auth',
      url: 'https://auth.example.com',
    });

    const dedupKey = `SERVICE_DOWN:${svc._id}`;
    const results = await Promise.all(
      Array.from({ length: 5 }, () =>
        openIncident({
          ownerId: owner.user._id,
          serviceId: svc._id,
          type: 'SERVICE_DOWN',
          severity: 'HIGH',
          dedupKey,
          title: 'Auth down',
          now: new Date('2026-12-20T06:00:00Z'),
        })
      )
    );

    expect(results.filter((r) => r.created)).toHaveLength(1);
    expect(await Incident.countDocuments({ ownerId: owner.user._id })).toBe(1);

    const escalated = await openIncident({
      ownerId: owner.user._id,
      serviceId: svc._id,
      type: 'SERVICE_DOWN',
      severity: 'CRITICAL',
      dedupKey,
      title: 'Auth down',
      now: new Date('2026-12-20T06:03:00Z'),
    });

    expect(escalated.created).toBe(false);
    expect(escalated.incident.severity).toBe('CRITICAL');
    expect(await Incident.countDocuments({ ownerId: owner.user._id })).toBe(1);

    const sameOrLower = await openIncident({
      ownerId: owner.user._id,
      serviceId: svc._id,
      type: 'SERVICE_DOWN',
      severity: 'MEDIUM',
      dedupKey,
      title: 'Auth down',
      now: new Date('2026-12-20T06:04:00Z'),
    });
    expect(sameOrLower.created).toBe(false);
    expect(sameOrLower.incident.severity).toBe('CRITICAL');

    const nothingToResolve = await resolveByDedupKey({
      ownerId: owner.user._id,
      dedupKey: 'NON_EXISTENT_KEY',
    });
    expect(nothingToResolve).toBeNull();

    const openedByActions = await applyActions(svc, [
      {
        type: 'OPEN_INCIDENT',
        incidentType: 'HIGH_LATENCY',
        severity: 'MEDIUM',
        dedupKey: `HIGH_LATENCY:${svc._id}`,
        title: 'Auth slow',
      },
    ]);
    expect(openedByActions).toEqual({ opened: 1, resolved: 0 });

    const resolvedByActions = await applyActions(svc, [
      {
        type: 'RESOLVE_INCIDENT',
        incidentType: 'HIGH_LATENCY',
        dedupKey: `HIGH_LATENCY:${svc._id}`,
        note: 'Fast again',
      },
    ]);
    expect(resolvedByActions).toEqual({ opened: 0, resolved: 1 });
  });
});
