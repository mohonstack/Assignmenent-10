/**
 * Funding module routes — SSLCommerz sandbox payments (plan §7.6).
 * Mounted in app.js at /api/v1/funding.
 *
 * Access matrix:
 *   GET    /                      public — verified funding records (table)
 *   POST   /payments/initiate     auth   — create session → hosted checkout URL
 *   GET|POST /payments/success    browser callback — validate → record → redirect
 *   GET|POST /payments/fail       browser callback
 *   GET|POST /payments/cancel     browser callback
 *   POST   /payments/ipn          gateway server-to-server — validate + record
 *
 * Security model (requirements: never trust the frontend, verify with the
 * gateway, save only verified payments, prevent duplicates):
 *   - initiate is the ONLY authenticated write and takes just an amount;
 *     payer identity comes from the JWT (req.user), never the body.
 *   - every success path re-validates val_id with SSLCommerz's validation
 *     API and compares the gateway amount/currency against our record.
 *   - callbacks/IPN are idempotent (paid-guard + unique transactionId index).
 */
const router = require('express').Router();

const requireAuth = require('../../middleware/auth.middleware');
const validate = require('../../middleware/validate.middleware');
const controller = require('./funding.controller');
const { initiatePaymentSchema, listQuerySchema } = require('./funding.validation');

// ── Collection ───────────────────────────────────────────────────────────────
router.get('/', validate(listQuerySchema, 'query'), controller.list);

// ── Payment session (authenticated) ─────────────────────────────────────────
router.post('/payments/initiate', requireAuth, validate(initiatePaymentSchema), controller.initiate);

// ── Browser callbacks (SSLCommerz redirects here) ───────────────────────────
// Both verbs are accepted: the hosted checkout uses GET redirects, while the
// plan documents POST for the same paths.
router.route('/payments/success').get(controller.success).post(controller.success);
router.route('/payments/fail').get(controller.fail).post(controller.fail);
router.route('/payments/cancel').get(controller.cancel).post(controller.cancel);

// ── IPN listener (gateway → server, form-encoded) ───────────────────────────
router.post('/payments/ipn', controller.ipn);

module.exports = router;
