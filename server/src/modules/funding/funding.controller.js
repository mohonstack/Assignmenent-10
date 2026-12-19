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
  return res.redirect(`${base}/funding?${query}`);
}

/** GET|POST /payments/success — verify before ever showing "success". */
const success = asyncHandler(async (req, res) => {
  const { status } = await service.handleBrowserCallback('success', req.query);
  return redirectBack(res, status, req.query.tran_id);
});

/** GET|POST /payments/fail. */
const fail = asyncHandler(async (req, res) => {
  const { status } = await service.handleBrowserCallback('fail', req.query);
  return redirectBack(res, status, req.query.tran_id);
});

/** GET|POST /payments/cancel. */
const cancel = asyncHandler(async (req, res) => {
  const { status } = await service.handleBrowserCallback('cancel', req.query);
  return redirectBack(res, status, req.query.tran_id);
});

/** POST /payments/ipn — gateway → us, always re-validated server-side. */
const ipn = asyncHandler(async (req, res) => {
  const { outcome } = await service.handleIpn(req.body);
  return sendSuccess(res, { outcome }, { message: 'IPN processed' });
});

module.exports = { list, initiate, success, fail, cancel, ipn };
