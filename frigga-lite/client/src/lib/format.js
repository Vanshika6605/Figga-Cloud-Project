/**
 * Formats integer cents into a USD string with one final division.
 * @param {number} cents
 * @returns {string}
 */
export function formatCents(cents) {
  const safeCents = Math.round(Number(cents) || 0);
  const dollars = (safeCents / 100).toFixed(2);
  return `$${dollars}`;
}

/**
 * Formats a timestamp relative to `now` (e.g. "12s ago", "4 min ago", "2h ago").
 * @param {string|Date|null|undefined} dateInput
 * @param {number} [now=Date.now()]
 * @returns {string}
 */
export function formatRelativeTime(dateInput, now = Date.now()) {
  if (!dateInput) return 'Never';
  const ts = new Date(dateInput).getTime();
  if (Number.isNaN(ts)) return 'Never';
  const diffSec = Math.max(0, Math.floor((now - ts) / 1000));
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} min ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return new Date(ts).toLocaleDateString();
}

/**
 * Returns true if `dateInput` is older than `maxAgeMs` (default 2 minutes).
 * @param {string|Date|null|undefined} dateInput
 * @param {number} [now=Date.now()]
 * @param {number} [maxAgeMs=120000]
 * @returns {boolean}
 */
export function isStaleTimestamp(dateInput, now = Date.now(), maxAgeMs = 120000) {
  if (!dateInput) return false;
  const ts = new Date(dateInput).getTime();
  if (Number.isNaN(ts)) return false;
  return now - ts > maxAgeMs;
}
