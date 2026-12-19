/**
 * Funding module validation schemas.
 *
 * Amount bounds mirror the official SSLCommerz rules (decimal 10,2,
 * 10.00 – 500000.00 BDT) and the currency is fixed to BDT server-side —
 * the client can never choose a currency or bypass the bounds.
 */

/** The only currency this app processes (SSLCommerz platform currency). */
const CURRENCY = 'BDT';
/** Official SSLCommerz amount bounds. */
const MIN_AMOUNT = 10;
const MAX_AMOUNT = 500000;

/**
 * POST /api/v1/funding/payments/initiate — the ONLY client input is the
 * amount. Payer identity always comes from the verified token (req.user).
 */
const initiatePaymentSchema = {
  amount: { required: true, type: 'number', min: MIN_AMOUNT, max: MAX_AMOUNT },
};

/** GET /api/v1/funding — public table paging. */
const listQuerySchema = {
  page: { type: 'number', min: 1, max: 100000 },
  limit: { type: 'number', min: 1, max: 100 },
};

module.exports = { CURRENCY, MIN_AMOUNT, MAX_AMOUNT, initiatePaymentSchema, listQuerySchema };
