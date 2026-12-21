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
const logger = require('../../utils/logger');

const INIT_PATH = '/gwprocess/v4/api.php';
const VALIDATE_PATH = '/validator/api/validationserverAPI.php';
const REQUEST_TIMEOUT_MS = 15000;

/**
 * Log WHY a gateway fetch failed — enough to tell DNS failure (ENOTFOUND),
 * connect timeout (ETIMEDOUT / UND_ERR_CONNECT_TIMEOUT), refusal, etc.
 * apart in `vercel logs`, without leaking anything: only the gateway HOST
 * is logged (never the full URL — the validation URL embeds store_passwd),
 * and query strings are stripped from error messages.
 *
 * @param {string} where which call failed (createSession / validatePayment)
 * @param {unknown} err the fetch rejection
 */
function logGatewayUnreachable(where, err) {
  let host = '(unparseable)';
  try {
    host = new URL(baseUrl()).host;
  } catch {
    /* keep the placeholder — a bad base URL is itself the clue */
  }
  const cause = (err && typeof err === 'object' && err.cause) || err || {};
  const code = cause.code || err?.name || 'UNKNOWN';
  const message = String(cause.message || err?.message || '')
    .replace(/\?[^\s"']*/g, '?…') // never echo a query string (secrets live there)
    .slice(0, 200);
  logger.error(`SSLCommerz ${where} unreachable → ${host} [${code}] ${message}`.trim());
}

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
  } catch (err) {
    logGatewayUnreachable('createSession', err);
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
  } catch (err) {
    logGatewayUnreachable('validatePayment', err);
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

/** Checkout-page probe timeout — the page normally answers in well under 1s. */
const CHECKOUT_VERIFY_TIMEOUT_MS = 6000;

/**
 * Confirm a hosted-checkout URL actually serves the checkout UI.
 *
 * The sandbox occasionally answers a just-created session's page with its
 * generic JSON error envelope
 *   { success:false, message:"Server Error: …", meta:{ api_version:"v1", … } }
 * instead of the checkout HTML. A browser navigated there would be stranded
 * on raw gateway JSON with no way back to the app, so the service probes the
 * URL before handing it to the client.
 *
 * @param {string} url redirectGatewayURL / GatewayPageURL from createSession
 * @returns {Promise<boolean|null>} false ONLY when the gateway confirmedly
 *   serves its error envelope; true when the page looks fine (HTML or any
 *   non-envelope body); null when the probe itself could not run (network
 *   hiccup) — callers must treat null as "unknown" and NOT block, because
 *   the browser may still succeed.
 */
async function verifyCheckoutUrl(url) {
  let res;
  try {
    res = await fetch(url, {
      headers: { 'User-Agent': 'LifeDrop-checkout-verify/1.0' },
      signal: AbortSignal.timeout(CHECKOUT_VERIFY_TIMEOUT_MS),
    });
  } catch {
    return null;
  }

  let text;
  try {
    text = await res.text();
  } catch {
    return null;
  }

  try {
    const body = JSON.parse(text);
    if (body && body.success === false && body.meta && body.meta.api_version) {
      return false; // the gateway's own error envelope — page is broken
    }
  } catch {
    /* not JSON → checkout HTML (or anything else non-envelope) → fine */
  }
  return true;
}

module.exports = {
  isConfigured,
  baseUrl,
  createSession,
  validatePayment,
  isPaidStatus,
  verifyCheckoutUrl,
};
