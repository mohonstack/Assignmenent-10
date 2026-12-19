/**
 * Unit tests for the Give Fund amount rules:
 *   lib/funding-rules.js — client mirror of the server's
 *   funding.validation.js (SSLCommerz official bounds 10–500000 BDT).
 * No framework — plain Node assertions. Run: cd client && npm test
 */
import { createRequire } from 'module';

const require = createRequire(import.meta.url); // anchored here → client/lib
const {
  FUNDING_CURRENCY,
  MIN_FUND_AMOUNT,
  MAX_FUND_AMOUNT,
  validateFundAmount,
  toAmount,
} = require('../lib/funding-rules.js');

let passed = 0;
let failed = 0;

function check(name, condition, detail = '') {
  if (condition) {
    passed += 1;
    console.log(`PASS  ${name}${detail ? ` — ${detail}` : ''}`);
  } else {
    failed += 1;
    console.log(`FAIL  ${name}${detail ? ` — ${detail}` : ''}`);
  }
}

// ── Constants (must mirror the server) ───────────────────────────────────────
console.log('── constants ──');
check('currency is BDT', FUNDING_CURRENCY === 'BDT', FUNDING_CURRENCY);
check('minimum is 10 BDT (SSLCommerz official bound)', MIN_FUND_AMOUNT === 10, String(MIN_FUND_AMOUNT));
check('maximum is 500000 BDT (SSLCommerz official bound)', MAX_FUND_AMOUNT === 500000, String(MAX_FUND_AMOUNT));

// ── Required / empty ─────────────────────────────────────────────────────────
console.log('── required ──');
check('empty string → required', validateFundAmount('') === 'Amount is required');
check('whitespace only → required', validateFundAmount('   ') === 'Amount is required');
check('null → required', validateFundAmount(null) === 'Amount is required');
check('undefined → required', validateFundAmount(undefined) === 'Amount is required');

// ── Non-numeric ──────────────────────────────────────────────────────────────
console.log('── numeric ──');
check('"abc" → not a number', validateFundAmount('abc') === 'Amount must be a valid number');
check('"5O" (letter O) → not a number', validateFundAmount('5O') === 'Amount must be a valid number');
check('boolean true → not a number', validateFundAmount(true) === 'Amount must be a valid number');
check('"৳50" → not a number', validateFundAmount('৳50') === 'Amount must be a valid number');

// ── Bounds + boundaries ──────────────────────────────────────────────────────
console.log('── bounds ──');
check('0 → below minimum', validateFundAmount(0) === 'Minimum amount is ৳10');
check('5 → below minimum', validateFundAmount(5) === 'Minimum amount is ৳10');
check('9.99 → below minimum (boundary)', validateFundAmount('9.99') === 'Minimum amount is ৳10');
check('-50 → below minimum (negative)', validateFundAmount(-50) === 'Minimum amount is ৳10');
check('10 → accepted (minimum boundary)', validateFundAmount(10) === null);
check('"10.00" → accepted (minimum boundary, string)', validateFundAmount('10.00') === null);
check('500000 → accepted (maximum boundary)', validateFundAmount(500000) === null);
check('500001 → above maximum (boundary)', validateFundAmount('500001') === 'Maximum amount is ৳500,000');
check('1000000 → above maximum', validateFundAmount(1000000) === 'Maximum amount is ৳500,000');

// ── Decimal precision (server stores decimal 10,2) ───────────────────────────
console.log('── decimals ──');
check('50 → accepted', validateFundAmount(50) === null);
check('"250.50" → accepted (2 decimals)', validateFundAmount('250.50') === null);
check('10.555 → more than 2 decimals', validateFundAmount('10.555') === 'Amount can have at most 2 decimal places');
check('123.456 → more than 2 decimals', validateFundAmount(123.456) === 'Amount can have at most 2 decimal places');

// ── toAmount (normalisation before the API call) ─────────────────────────────
console.log('── toAmount ──');
check('toAmount("50") → 50', toAmount('50') === 50, String(toAmount('50')));
check('toAmount("250.50") → 250.5', toAmount('250.50') === 250.5, String(toAmount('250.50')));
check('toAmount(10) → 10', toAmount(10) === 10);
check('toAmount("10.556") rounds to 2 decimals', toAmount('10.556') === 10.56, String(toAmount('10.556')));

// ── Summary ──────────────────────────────────────────────────────────────────
console.log('\n============================================================');
console.log(`TOTAL: ${passed + failed}  PASS: ${passed}  FAIL: ${failed}`);
process.exit(failed ? 1 : 0);
