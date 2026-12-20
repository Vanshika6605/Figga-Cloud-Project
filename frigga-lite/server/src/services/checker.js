import { performance } from 'node:perf_hooks';
import axios from 'axios';

const PROBE_TIMEOUT_MS = 5000;
const MAX_REDIRECTS = 3;
const MAX_CONTENT_LENGTH = 1000000;
const MAX_ERROR_LENGTH = 200;

/**
 * Probes a single service URL and returns its check outcome.
 * Returns a synthetic 503 without network I/O when service.simulateOutage is true.
 * @param {{ url: string, expectedStatus: number, simulateOutage?: boolean }} service
 * @returns {Promise<{ ok: boolean, statusCode: number | null, latencyMs: number | null, error: string | null }>}
 */
export async function checkService(service) {
  if (service.simulateOutage) {
    return {
      ok: false,
      statusCode: 503,
      latencyMs: null,
      error: 'Simulated outage',
    };
  }

  const startedAt = performance.now();
  try {
    const response = await axios.get(service.url, {
      timeout: PROBE_TIMEOUT_MS,
      validateStatus: () => true,
      maxRedirects: MAX_REDIRECTS,
      maxContentLength: MAX_CONTENT_LENGTH,
      headers: {
        'User-Agent': 'Frigga-Lite/1.0',
      },
    });

    const latencyMs = Math.round(performance.now() - startedAt);
    const statusCode = response.status;
    const ok = statusCode === service.expectedStatus;
    const error = ok ? null : `Unexpected status ${statusCode} (expected ${service.expectedStatus})`;

    return { ok, statusCode, latencyMs, error: error ? error.slice(0, MAX_ERROR_LENGTH) : null };
  } catch (err) {
    const message = String(err?.message || 'Network error').slice(0, MAX_ERROR_LENGTH);
    return {
      ok: false,
      statusCode: null,
      latencyMs: null,
      error: message,
    };
  }
}
