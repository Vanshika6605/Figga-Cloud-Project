/**
 * Pure statistical cost anomaly detection. No I/O, no Date.now().
 */

/**
 * Detects whether `current` hourly cost is an anomaly against `history` (previous full hours in cents).
 * @param {number[]} history - Previous full hourly cost buckets in integer cents.
 * @param {number} current - Current hourly cost bucket in integer cents.
 * @param {{ minSamples?: number, sigmas?: number, stdFloorRatio?: number }} [opts]
 * @returns {{ isAnomaly: boolean, mean: number, std: number, threshold: number, ratio: number }}
 */
export function detectCostAnomaly(history, current, opts = {}) {
  const { minSamples = 24, sigmas = 3, stdFloorRatio = 0.05 } = opts;

  if (!history.length) {
    return { isAnomaly: false, mean: 0, std: 0, threshold: 0, ratio: 0 };
  }

  const mean = history.reduce((sum, val) => sum + val, 0) / history.length;
  const variance = history.reduce((sum, val) => sum + (val - mean) ** 2, 0) / history.length;
  const rawStd = Math.sqrt(variance);
  const std = Math.max(rawStd, mean * stdFloorRatio);
  const threshold = mean + sigmas * std;
  const ratio = mean > 0 ? current / mean : 0;
  const isAnomaly = history.length >= minSamples && current > threshold;

  return { isAnomaly, mean, std, threshold, ratio };
}
