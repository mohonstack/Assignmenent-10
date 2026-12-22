/**
 * Funding controller — thin HTTP layer over funding.service.
 *
 * Two response shapes:
 *   JSON      — GET / (table) and POST /payments/initiate (checkout URL)
 *   redirect  — browser callbacks (success/fail/cancel) send the user back
 *               to the frontend with a VERIFIED outcome; the frontend never
 *               decides whether a payment happened (the API re-validated it).
 */
const asyncHandler = require('../../utils/asyncHandler');
const { sendSuccess } = require('../../utils/response');
const env = require('../../config/env');
const service = require('./funding.service');

/** GET / — verified funding records (public). */
const list = asyncHandler(async (req, res) => {
  const { records, meta } = await service.listFunding(req.query);
  return sendSuccess(res, { funding: records }, { message: 'Funding records fetched', meta });
});

/** POST /payments/initiate — auth required; returns the hosted checkout URL. */
const initiate = asyncHandler(async (req, res) => {
  const { tranId, redirectUrl } = await service.initializePayment(req.user, req.body.amount);
  return sendSuccess(
    res,
    { tranId, redirectUrl },
    { statusCode: 201, message: 'Payment session created — redirecting to SSLCommerz' }
  );
});

/** Send the browser back to the frontend's /funding result banner. */
function redirectBack(res, status, tranId) {
  const base = env.APP_BASE_URL.replace(/\/+$/, '');
  const query = `payment=${encodeURIComponent(status)}${
    tranId ? `&tran_id=${encodeURIComponent(tranId)}` : ''
  }`;
  // Explicit status: on Vercel the runtime decorates res.redirect with its
  // own helper (own property, shadows Express's) that treats a URL-only call
  // as 307 with an empty body. Passing 302 keeps local and production
  // behaviour identical, and lets browsers turn the gateway's POST callback
  // into a page-load GET on the frontend.
  return res.redirect(302, `${base}/funding?${query}`);
}

/**
 * Browser callbacks reach us two ways: a GET redirect carrying tran_id /
 * val_id / status in the query string, OR the gateway completion page's
 * auto-submitting POST form carrying the same fields in the BODY (no query).
 * Read both — but never trust either: handleBrowserCallback re-validates
 * val_id with the gateway's validation API before recording anything.
 */
function callbackPayload(req) {
  return { ...req.query, ...req.body };
}

/** GET|POST /payments/success — verify before ever showing "success". */
const success = asyncHandler(async (req, res) => {
  const payload = callbackPayload(req);
  const { status } = await service.handleBrowserCallback('success', payload);
  return redirectBack(res, status, payload.tran_id);
});

/** GET|POST /payments/fail. */
const fail = asyncHandler(async (req, res) => {
  const payload = callbackPayload(req);
  const { status } = await service.handleBrowserCallback('fail', payload);
  return redirectBack(res, status, payload.tran_id);
});

/** GET|POST /payments/cancel. */
const cancel = asyncHandler(async (req, res) => {
  const payload = callbackPayload(req);
  const { status } = await service.handleBrowserCallback('cancel', payload);
  return redirectBack(res, status, payload.tran_id);
});

/** POST /payments/ipn — gateway → us, always re-validated server-side. */
const ipn = asyncHandler(async (req, res) => {
  const { outcome } = await service.handleIpn(req.body);
  return sendSuccess(res, { outcome }, { message: 'IPN processed' });
});

module.exports = { list, initiate, success, fail, cancel, ipn };
