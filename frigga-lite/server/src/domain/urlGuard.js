import { URL } from 'node:url';

const BLOCKED_HOSTNAMES = new Set(['localhost', '127.0.0.1', '0.0.0.0', '::1']);

/**
 * Checks whether an IPv4 address falls inside loopback or private/link-local ranges.
 * @param {string} hostname - Normalized hostname without brackets.
 * @returns {boolean}
 */
function isPrivateOrLoopbackIPv4(hostname) {
  const parts = hostname.split('.');
  if (parts.length !== 4) return false;

  const octets = parts.map((p) => (/^\d+$/.test(p) ? Number(p) : -1));
  if (octets.some((n) => n < 0 || n > 255)) return false;

  const [a, b] = octets;
  if (a === 10) return true;
  if (a === 127) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 169 && b === 254) return true;
  if (a === 0) return true;

  return false;
}

/**
 * Pure SSRF guard that validates http/https URLs and blocks loopback/private hosts outside development.
 * @param {string} urlString - Candidate URL string.
 * @param {string} [nodeEnv='production'] - Current NODE_ENV value.
 * @returns {boolean} True when the URL is safe to probe.
 */
export function isSafeUrl(urlString, nodeEnv = 'production') {
  let parsed;
  try {
    parsed = new URL(urlString);
  } catch {
    return false;
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return false;
  }

  if (nodeEnv === 'development') {
    return true;
  }

  const hostname = parsed.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (!hostname || BLOCKED_HOSTNAMES.has(hostname)) {
    return false;
  }

  if (isPrivateOrLoopbackIPv4(hostname)) {
    return false;
  }

  return true;
}
