import http from 'node:http';
import { describe, expect, jest, test } from '@jest/globals';
import { Incident } from '../../src/models/Incident.js';
import { Service } from '../../src/models/Service.js';
import { checkService } from '../../src/services/checker.js';
import { runChecksTick } from '../../src/services/monitorService.js';
import { createUser } from '../helpers.js';

describe('MonitorService', () => {
  test('runChecksTick with no active services returns zero counts', async () => {
    const summary = await runChecksTick();
    expect(summary).toEqual({ checked: 0, opened: 0, resolved: 0, errors: 0 });
  });

  test('two failing ticks open one SERVICE_DOWN incident and two succeeding ticks resolve it', async () => {
    const { user } = await createUser();
    const svc = await Service.create({
      owner: user._id,
      name: 'Checkout',
      url: 'https://checkout.example.com',
    });

    const failCheck = jest.fn(async () => ({
      ok: false,
      statusCode: 503,
      latencyMs: 120,
      error: 'Service Unavailable',
    }));

    await runChecksTick({ now: new Date('2026-12-20T06:00:00Z'), check: failCheck });
    const tick2 = await runChecksTick({ now: new Date('2026-12-20T06:00:30Z'), check: failCheck });
    expect(tick2).toEqual({ checked: 1, opened: 1, resolved: 0, errors: 0 });
    expect(await Incident.countDocuments({ ownerId: user._id, active: true })).toBe(1);

    const okCheck = jest.fn(async () => ({ ok: true, statusCode: 200, latencyMs: 75, error: null }));

    await runChecksTick({ now: new Date('2026-12-20T06:01:00Z'), check: okCheck });
    const tick4 = await runChecksTick({ now: new Date('2026-12-20T06:01:30Z'), check: okCheck });
    expect(tick4).toEqual({ checked: 1, opened: 0, resolved: 1, errors: 0 });
    expect(await Incident.countDocuments({ ownerId: user._id, active: true })).toBe(0);
    expect((await Service.findById(svc._id)).currentStatus).toBe('UP');
  });

  test('simulateOutage true fails without calling network', async () => {
    const res = await checkService({
      url: 'https://should-not-be-called.invalid',
      expectedStatus: 200,
      simulateOutage: true,
    });
    expect(res).toEqual({
      ok: false,
      statusCode: 503,
      latencyMs: null,
      error: 'Simulated outage',
    });
  });

  test('overlapping tick skips immediately and one throwing service does not stop others', async () => {
    const { user } = await createUser();
    await Service.create([
      { owner: user._id, name: 'Crashing', url: 'https://crash.example.com' },
      { owner: user._id, name: 'Healthy', url: 'https://healthy.example.com' },
    ]);

    let release;
    const gate = new Promise((resolve) => {
      release = resolve;
    });

    const mixedCheck = async (svc) => {
      if (svc.name === 'Crashing') {
        throw new Error('Boom');
      }
      await gate;
      return { ok: true, statusCode: 200, latencyMs: 50, error: null };
    };

    const first = runChecksTick({ now: new Date('2026-12-20T06:00:00Z'), check: mixedCheck });
    const overlapping = await runChecksTick({
      now: new Date('2026-12-20T06:00:05Z'),
      check: mixedCheck,
    });
    expect(overlapping.skipped).toBe(true);

    release();
    const summary = await first;
    expect(summary).toEqual({ checked: 1, opened: 0, resolved: 0, errors: 1 });
  });

  test('checkService handles 200 OK, unexpected status, and network errors over HTTP', async () => {
    const server = http.createServer((req, res) => {
      res.statusCode = req.url === '/ok' ? 200 : 502;
      res.end('ok');
    });

    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address();

    try {
      const okRes = await checkService({
        url: `http://127.0.0.1:${port}/ok`,
        expectedStatus: 200,
      });
      expect(okRes.ok).toBe(true);
      expect(okRes.statusCode).toBe(200);
      expect(typeof okRes.latencyMs).toBe('number');
      expect(okRes.error).toBeNull();

      const badStatus = await checkService({
        url: `http://127.0.0.1:${port}/fail`,
        expectedStatus: 200,
      });
      expect(badStatus.ok).toBe(false);
      expect(badStatus.statusCode).toBe(502);
      expect(badStatus.error).toContain('Unexpected status 502');
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }

    const netErr = await checkService({
      url: `http://127.0.0.1:${port}/ok`,
      expectedStatus: 200,
    });
    expect(netErr.ok).toBe(false);
    expect(netErr.statusCode).toBeNull();
    expect(netErr.latencyMs).toBeNull();
    expect(typeof netErr.error).toBe('string');
  });
});
