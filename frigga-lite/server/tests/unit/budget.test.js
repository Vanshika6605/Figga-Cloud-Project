import { describe, expect, test } from '@jest/globals';
import { isOverBudget } from '../../src/domain/budget.js';

describe('isOverBudget', () => {
  test('returns true only when totalCents is strictly greater than budgetCents', () => {
    expect(isOverBudget(12001, 12000)).toBe(true);
    expect(isOverBudget(12000, 12000)).toBe(false);
    expect(isOverBudget(11999, 12000)).toBe(false);
  });
});
