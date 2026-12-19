/**
 * SSLCommerz gateway client — official v4 endpoints (sandbox by default).
 *
 *   POST  {base}/gwprocess/v4/api.php                    create a checkout session
 *   GET   {base}/validator/api/validationserverAPI.php   verify a transaction
 *
 * Sandbox base: https://sandbox.sslcommerz.com
 * Live base:    https://securepay.sslcommerz.com   (set SSLCOMMERZ_BASE_URL)
 *
 * Credentials come ONLY from the environment (SSLCOMMERZ_STORE_ID /
 * SSLCOMMERZ_STORE_PASSWORD — see .env.example) and are never hard-coded.
 * Official sandbox test credentials published by SSLCommerz: testbox / qwerty.
 *
 * Per the official integration document:
 *   - total_amount must be 10.00 – 500000.00 (BDT here)
 *   - the validation API is the ONLY authority for "was this paid?" — its
 *     `status` (VALID / VALIDATED / INVALID_TRANSACTION / …), `tran_id` and
 *     `amount` must all be checked before recording anything.
 */
const env = require('../../config/env');
const ApiError = require('../../utils/ApiError');

const INIT_PATH = '/gwprocess/v4/api.php';
const VALIDATE_PATH = '/validator/api/validationserverAPI.php';
const REQUEST_TIMEOUT_MS = 15000;

/** Gateway credentials present? (init is refused with 503 until they are). */
function isConfigured() {
  return Boolean(env.SSLCOMMERZ_STORE_ID && env.SSLCOMMERZ_STORE_PASSWORD);
}

/** Gateway origin without a trailing slash. */
function baseUrl() {
  const configured = (env.SSLCOMMERZ_BASE_URL || '').trim().replace(/\/+$/, '');
  return configured || 'https://sandbox.sslcommerz.com';
}

/**
 * Create a hosted-checkout session (initiation API).
 *
 * @param {Record<string, string|number>} fields payload WITHOUT store creds
 * @returns {Promise<object>} the gateway's JSON response
 * @throws {ApiError} 502 when the gateway is unreachable / unreadable
 */
async function createSession(fields) {
  const body = new URLSearchParams({
    store_id: env.SSLCOMMERZ_STORE_ID,
    store_passwd: env.SSLCOMMERZ_STORE_PASSWORD,
  });
  for (const [key, value] of Object.entries(fields)) {
    body.set(key, String(value));
  }

  let res;
  try {
    res = await fetch(`${baseUrl()}${INIT_PATH}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body,
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch {
    throw new ApiError(502, 'Could not reach the payment gateway');
  }

  if (!res.ok) {
    throw new ApiError(502, `Payment gateway error (HTTP ${res.status})`);
  }

  try {
    return await res.json();
  } catch {
    throw new ApiError(502, 'Payment gateway returned an unreadable response');
  }
}

/**
 * Verify a transaction with the Order Validation API — the server-side
 * authority for every payment decision (never trust browser callbacks).
 *
 * @param {string} valId validation id from the callback / IPN
 * @returns {Promise<object|null>} parsed validation response, or null when
 *   the gateway is unreachable / unreadable (caller must treat null as
 *   UNVERIFIED — i.e. never save a funding record).
 */
async function validatePayment(valId) {
  const url = new URL(`${baseUrl()}${VALIDATE_PATH}`);
  url.searchParams.set('val_id', valId);
  url.searchParams.set('store_id', env.SSLCOMMERZ_STORE_ID);
  url.searchParams.set('store_passwd', env.SSLCOMMERZ_STORE_PASSWORD);
  url.searchParams.set('v', '1');
  url.searchParams.set('format', 'json');

  let res;
  try {
    res = await fetch(url, { signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
  } catch {
    return null;
  }
  if (!res.ok) return null;

  try {
    const json = await res.json();
    return json && typeof json === 'object' ? json : null;
  } catch {
    return null;
  }
}

/** Statuses the validation API reports as "money actually moved". */
function isPaidStatus(status) {
  return status === 'VALID' || status === 'VALIDATED';
}

module.exports = { isConfigured, baseUrl, createSession, validatePayment, isPaidStatus };
