import { describe, it, expect } from 'vitest';
import { detectAnomaly, mean, stdDev, zScore } from '../../src/domain/anomaly.js';

describe('anomaly detection', () => {
  it('computes mean and standard deviation', () => {
    expect(mean([10, 20, 30])).toBe(20);
    expect(Number(stdDev([10, 20, 30]).toFixed(2))).toBe(8.16);
  });

  it('flags a sharp spike relative to baseline', () => {
    const baseline = [1.1, 1.0, 1.2, 1.15, 1.05, 1.1];
    const result = detectAnomaly(3.5, baseline);
    expect(result.isAnomaly).toBe(true);
    expect(result.z).toBeGreaterThan(2);
    expect(result.ratio).toBeGreaterThan(1.5);
  });

  it('does not flag normal jitter', () => {
    const baseline = [100, 110, 95, 105, 102];
    const result = detectAnomaly(112, baseline);
    expect(result.isAnomaly).toBe(false);
    expect(zScore(112, baseline)).toBeLessThan(2);
  });
});
