/**
 * Pure daily budget check. No I/O, no Date.now().
 */

/**
 * Returns true only when totalCents is strictly greater than budgetCents.
 * @param {number} totalCents - Total spend in integer cents.
 * @param {number} budgetCents - Daily budget limit in integer cents.
 * @returns {boolean}
 */
export function isOverBudget(totalCents, budgetCents) {
  return totalCents > budgetCents;
}
