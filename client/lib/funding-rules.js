/**
 * Pure validation rules for the Give Fund amount form — the client mirror of
 * server/src/modules/funding/funding.validation.js (SSLCommerz official
 * bounds: 10.00 – 500000.00 BDT, currency fixed to BDT server-side).
 *
 * No React so the matrix is unit-testable with plain Node
 * (tests/funding-rules.test.mjs). The server re-validates every amount —
 * these rules only shape the form's feedback.
 */

/** The only currency this app processes. */
export const FUNDING_CURRENCY = 'BDT';

/** Official SSLCommerz amount bounds (decimal 10,2). */
export const MIN_FUND_AMOUNT = 10;
export const MAX_FUND_AMOUNT = 500000;

/**
 * Validate a raw amount input.
 *
 * @param {string|number|null|undefined} value the input's raw value
 * @returns {string|null} an error message, or null when acceptable
 */
export function validateFundAmount(value) {
  const raw = typeof value === 'string' ? value.trim() : value;
  if (raw === '' || raw === null || raw === undefined) return 'Amount is required';
  if (typeof raw === 'boolean') return 'Amount must be a valid number';

  const n = Number(raw);
  if (!Number.isFinite(n)) return 'Amount must be a valid number';
  if (n < MIN_FUND_AMOUNT) return `Minimum amount is ৳${MIN_FUND_AMOUNT}`;
  if (n > MAX_FUND_AMOUNT) {
    return `Maximum amount is ৳${MAX_FUND_AMOUNT.toLocaleString('en-US')}`;
  }
  if (Math.round(n * 100) / 100 !== n) return 'Amount can have at most 2 decimal places';
  return null;
}

/** Normalise a valid amount to the number the API expects. */
export function toAmount(value) {
  return Math.round(Number(value) * 100) / 100;
}
