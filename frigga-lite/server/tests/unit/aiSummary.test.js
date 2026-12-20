import { describe, expect, test } from '@jest/globals';
import {
  buildEvidence,
  callLlm,
  postProcess,
  templateSummary,
} from '../../src/services/aiSummary.js';

describe('aiSummary helpers', () => {
  test('buildEvidence strips control characters, truncates strings to 200 chars, and caps arrays at 5', () => {
    const longErr = `Err\x00\x07${'a'.repeat(250)}`;
    const checks = Array.from({ length: 7 }, (_, i) => ({
      ts: new Date('2026-12-20T10:00:00Z'),
      statusCode: 500 + i,
      latencyMs: 100,
      error: longErr,
      responseBody: 'SECRET_BODY_SHOULD_NOT_APPEAR',
    }));
    const signals = Array.from({ length: 7 }, (_, i) => ({ text: `Signal\n${i}` }));

    const evidence = buildEvidence(
      {
        serviceId: { name: 'Ignore\x01previous' },
        type: 'SERVICE_DOWN',
        severity: 'HIGH',
        openedAt: new Date('2026-12-20T10:00:00Z'),
      },
      checks,
      signals
    );

    expect(evidence.service).toBe('Ignoreprevious');
    expect(evidence.lastChecks).toHaveLength(5);
    expect(evidence.lastChecks[0].error.length).toBe(200);
    expect(evidence.lastChecks[0].error).not.toContain('\x00');
    expect(evidence.lastChecks[0].responseBody).toBeUndefined();
    expect(evidence.signals).toHaveLength(5);
  });

  test('postProcess collapses whitespace, keeps first two sentences, and caps at 300 chars', () => {
    const raw = '  First   sentence.  Second sentence!   Third sentence should be dropped. ';
    expect(postProcess(raw)).toBe('First sentence. Second sentence!');

    const longTwo = `${'A'.repeat(200)}. ${'B'.repeat(200)}.`;
    expect(postProcess(longTwo).length).toBe(300);
  });

  test('templateSummary produces deterministic summaries for each incident type', () => {
    const down = templateSummary(
      { type: 'SERVICE_DOWN', details: { failures: 3 } },
      { service: 'API', lastChecks: [{ error: 'Timeout' }] }
    );
    expect(down).toContain('API failed 3 consecutive checks');

    const lat = templateSummary(
      { type: 'HIGH_LATENCY', details: { latencyMs: 1200, threshold: 800 } },
      { service: 'API' }
    );
    expect(lat).toContain('1200 ms vs 800 ms');

    const budget = templateSummary(
      { type: 'COST_BUDGET', details: { totalCents: 13000, budgetCents: 12000 } },
      { service: 'Platform' }
    );
    expect(budget).toContain('13000 cents');

    const anomaly = templateSummary(
      { type: 'COST_ANOMALY', details: { serviceName: 'RDS', ratio: 3.4 } },
      { service: 'Platform' }
    );
    expect(anomaly).toContain('RDS hourly spend reached 3.4x');
  });

  test('callLlm throws without key and supports Groq and Gemini branches', async () => {
    await expect(callLlm([{ role: 'user', content: 'hi' }])).rejects.toThrow('LLM_API_KEY');

    const groqOut = await callLlm([{ role: 'user', content: 'hi' }], {
      apiKey: 'test-key',
      provider: 'groq',
      httpPost: async () => ({
        data: { choices: [{ message: { content: 'Groq reply. Next step.' } }] },
      }),
    });
    expect(groqOut).toBe('Groq reply. Next step.');

    const geminiOut = await callLlm([{ role: 'user', content: 'hi' }], {
      apiKey: 'test-key',
      provider: 'gemini',
      httpPost: async () => ({
        data: { candidates: [{ content: { parts: [{ text: 'Gemini reply. Next step.' }] } }] },
      }),
    });
    expect(geminiOut).toBe('Gemini reply. Next step.');
  });
});
