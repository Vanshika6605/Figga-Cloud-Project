import { describe, expect, test } from '@jest/globals';
import { detectCostAnomaly } from '../../src/domain/anomaly.js';

describe('detectCostAnomaly', () => {
  test('flags a spike above mean + 3 * std when history has >= minSamples', () => {
    const history = Array.from({ length: 24 }, (_, i) => 1000 + (i % 2 === 0 ? 50 : -50));
    const result = detectCostAnomaly(history, 1400);

    expect(result.isAnomaly).toBe(true);
    expect(result.mean).toBe(1000);
    expect(result.std).toBe(50);
    expect(result.threshold).toBe(1150);
    expect(result.ratio).toBe(1.4);
  });

  test('does not flag a value below threshold', () => {
    const history = Array.from({ length: 24 }, (_, i) => 1000 + (i % 2 === 0 ? 50 : -50));
    const result = detectCostAnomaly(history, 1100);

    expect(result.isAnomaly).toBe(false);
  });

  test('applies stdFloorRatio on flat history so minor variations do not false-alert', () => {
    const flatHistory = Array(24).fill(1000);
    const smallBump = detectCostAnomaly(flatHistory, 1100);
    expect(smallBump.std).toBe(50); // 1000 * 0.05
    expect(smallBump.threshold).toBe(1150);
    expect(smallBump.isAnomaly).toBe(false);

    const bigSpike = detectCostAnomaly(flatHistory, 1200);
    expect(bigSpike.isAnomaly).toBe(true);
  });

  test('never alerts when history is shorter than minSamples', () => {
    const shortHistory = Array(23).fill(100);
    const result = detectCostAnomaly(shortHistory, 5000);

    expect(result.isAnomaly).toBe(false);
  });
});
