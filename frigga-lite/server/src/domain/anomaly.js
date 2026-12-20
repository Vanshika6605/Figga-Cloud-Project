/**
 * Pure statistical anomaly detection for latency and cost time-series.
 */

export function mean(values) {
  if (!values.length) return 0;
  return values.reduce((acc, v) => acc + v, 0) / values.length;
}

export function stdDev(values) {
  if (values.length < 2) return 0;
  const avg = mean(values);
  const variance = values.reduce((acc, v) => acc + (v - avg) ** 2, 0) / values.length;
  return Math.sqrt(variance);
}

/**
 * Computes z-score of `value` against a baseline array of numbers.
 */
export function zScore(value, baseline = []) {
  if (baseline.length < 3) return 0;
  const avg = mean(baseline);
  const sd = stdDev(baseline);
  if (sd === 0) return value > avg ? 3.0 : 0;
  return Number(((value - avg) / sd).toFixed(2));
}

/**
 * Detects whether a metric value is anomalous relative to baseline.
 */
export function detectAnomaly(value, baseline = [], { zThreshold = 2.0, minRatio = 1.5 } = {}) {
  if (!baseline.length) {
    return { isAnomaly: false, z: 0, baselineMean: 0, ratio: 1 };
  }

  const avg = mean(baseline);
  const z = zScore(value, baseline);
  const ratio = avg > 0 ? Number((value / avg).toFixed(2)) : 1;
  const isAnomaly = z >= zThreshold && ratio >= minRatio;

  return {
    isAnomaly,
    z,
    baselineMean: Number(avg.toFixed(2)),
    ratio,
  };
}
