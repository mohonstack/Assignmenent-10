/**
 * Funding service — SSLCommerz sandbox payments (DEVELOPMENT_PLAN.md §7.6).
 *
 * Collections (raw driver, same style as the users & donations modules):
 *   `funding`              — ONE record per VERIFIED payment only
 *                            (requirement: records are saved only after the
 *                            payment passes SSLCommerz's validation API)
 *   `payment_transactions` — every initiated attempt (state machine), used
 *                            to prevent duplicates and to reconcile callbacks
 *
 * Flow:
 *   1. initializePayment  → unique tran_id → session → hosted checkout URL
 *   2. browser callbacks / IPN → ALWAYS re-verify with the validation API
 *      (requirement: never trust frontend payment-success responses)
 *   3. markPaid           → amount + currency + tran_id must match OUR record
 *                            before anything is written; the `funding` insert
 *                            is guarded by a unique transactionId index so a
 *                            replayed IPN can never double-count
 *
 * Amount rules (official docs): 10.00 – 500000.00 BDT, currency BDT.
 */
const crypto = require('crypto');
const mongoose = require('mongoose');

const ApiError = require('../../utils/ApiError');
const env = require('../../config/env');
const ssl = require('./sslcommerz.lib');

/** BDT only — the SSLCommerz platform currency for this app. */
const CURRENCY = 'BDT';
/** Official SSLCommerz amount bounds (decimal 10,2). */
const MIN_AMOUNT = 10;
const MAX_AMOUNT = 500000;
/** Terminal/non-terminal states of an initiated attempt. */
const TX_STATUSES = ['pending', 'paid', 'failed', 'canceled'];

function transactionsCollection() {
  return mongoose.connection.db.collection('payment_transactions');
}

function fundingCollection() {
  return mongoose.connection.db.collection('funding');
}

// Unique indexes are the last line of defence against duplicate transactions
// (requirement 9). Built lazily on first use — idempotent, so concurrent
// callers simply share the same promise.
let indexesReady = null;
function ensureIndexes() {
  if (!indexesReady) {
    indexesReady = Promise.all([
      transactionsCollection().createIndex({ tranId: 1 }, { unique: true }),
      fundingCollection().createIndex({ transactionId: 1 }, { unique: true }),
    ]).catch((err) => {
      indexesReady = null; // allow a retry on the next request
      throw err;
    });
  }
  return indexesReady;
}

/**
 * Unique transaction id: `TXN` + base36 timestamp + random hex — no
 * separators and well under SSLCommerz's 30-char tran_id limit. The unique
 * index makes collisions impossible even in a pathological race.
 */
function generateTranId() {
  const stamp = Date.now().toString(36).toUpperCase();
  const random = crypto.randomBytes(4).toString('hex').toUpperCase();
  return `TXN${stamp}${random}`;
}

/** Round to the 2 decimals SSLCommerz accepts (decimal 10,2). */
function normalizeAmount(value) {
  return Math.round(Number(value) * 100) / 100;
}

function isConfigured() {
  return ssl.isConfigured();
}

/**
 * Create a payment attempt and a hosted-checkout session.
 *
 * @param {{id:string,name:string,email:string,district?:string}} user authenticated user (req.user)
 * @param {number} amount BDT, 10 – 500000
 * @returns {Promise<{tranId:string, redirectUrl:string}>}
 */
async function initializePayment(user, amount) {
  await ensureIndexes();

  const db = mongoose.connection.db;
  if (!db) throw ApiError.internal('Database is not connected');
  if (!ssl.isConfigured()) {
    throw new ApiError(503, 'Payment gateway is not configured — set SSLCOMMERZ_STORE_ID / SSLCOMMERZ_STORE_PASSWORD');
  }

  // Production must never hand the gateway localhost callback URLs: if
  // BETTER_AUTH_URL is unset/localhost here, every success/fail/cancel/IPN
  // URL in the transaction would point at localhost and could never be
  // reached. Refuse BEFORE a pending transaction is written.
  if (env.IS_PRODUCTION) {
    let callbackHost = '';
    try {
      callbackHost = new URL(`${env.BETTER_AUTH_URL}/api/v1/funding/payments/success`).hostname;
    } catch {
      callbackHost = '';
    }
    const isLocalhost =
      callbackHost === 'localhost' || callbackHost === '127.0.0.1' || callbackHost === '::1' || callbackHost === '[::1]';
    if (!callbackHost || isLocalhost) {
      throw new ApiError(503, 'Payment callbacks are misconfigured — set BETTER_AUTH_URL to the deployed backend URL');
    }
  }

  // Defence in depth: the route validates too, but the amount that reaches
  // the gateway is always re-checked here (requirement: server-side validation).
  const value = normalizeAmount(amount);
  if (!Number.isFinite(value) || value < MIN_AMOUNT || value > MAX_AMOUNT) {
    throw ApiError.badRequest(`Amount must be between ${MIN_AMOUNT}.00 and ${MAX_AMOUNT}.00 BDT`);
  }

  const tranId = generateTranId();
  const now = new Date();
  try {
    await transactionsCollection().insertOne({
      tranId,
      userId: new mongoose.Types.ObjectId(user.id),
      userName: user.name || null,
      userEmail: user.email || null,
      amount: value,
      currency: CURRENCY,
      status: 'pending',
      valId: null,
      createdAt: now,
      updatedAt: now,
    });
  } catch (err) {
    if (err?.code === 11000) {
      // Astronomically unlikely tran_id collision — one retry is plenty.
      return initializePayment(user, amount);
    }
    throw err;
  }

  const callbackBase = `${env.BETTER_AUTH_URL.replace(/\/+$/, '')}/api/v1/funding/payments`;
  let session;
  try {
    session = await ssl.createSession({
      total_amount: value.toFixed(2),
      currency: CURRENCY,
      tran_id: tranId,
      // Browser callbacks: SSLCommerz appends tran_id / val_id / status.
      success_url: `${callbackBase}/success`,
      fail_url: `${callbackBase}/fail`,
      cancel_url: `${callbackBase}/cancel`,
      ipn_url: `${callbackBase}/ipn`,
      // Customer block — identity comes from the verified token, never the body.
      cus_name: user.name || 'LifeDrop donor',
      cus_email: user.email || '',
      cus_phone: '01700000000',
      cus_add1: user.district ? `${user.district}, Bangladesh` : 'Bangladesh',
      cus_city: user.district || 'Dhaka',
      cus_country: 'Bangladesh',
      cus_postcode: '1000',
      shipping_method: 'NO',
      product_name: 'LifeDrop funding contribution',
      product_category: 'Donation',
      product_profile: 'non-physical-goods',
      // Echo the payer back so IPN/validation responses can be cross-checked.
      value_a: user.id,
    });
  } catch (err) {
    await markFailed(tranId, 'gateway session failed').catch(() => {});
    throw err;
  }

  // Prefer GatewayPageURL: it is the documented hosted checkout ("the main
  // URL which you will use for the integration") where the donor picks a
  // payment method. The bare redirectGatewayURL instead drops the donor on
  // an OTP page with NO gateway chosen (cardname= empty) — a dead end whose
  // completion endpoint answers with the gateway's JSON error envelope
  // (observed: {"success":false,…,"meta":{"api_version":"v1"}}), stranding
  // the payer on raw gateway JSON. Fall back to it only if the documented
  // URL is missing.
  const redirectUrl = session?.GatewayPageURL || session?.redirectGatewayURL;
  if (session?.status === 'SUCCESS' && redirectUrl) {
    // The gateway can serve its JSON error page instead of the checkout UI
    // for a just-created session (observed on the sandbox). Navigating there
    // strands the user on raw gateway JSON, so probe the URL first: retry
    // once after a short delay (session propagation), and only refuse when
    // the gateway confirmedly serves the error envelope both times. A probe
    // that could not run (null) never blocks — the browser may still succeed.
    let servesCheckout = await ssl.verifyCheckoutUrl(redirectUrl);
    if (servesCheckout === false) {
      await new Promise((resolve) => setTimeout(resolve, 800));
      servesCheckout = await ssl.verifyCheckoutUrl(redirectUrl);
    }
    if (servesCheckout === false) {
      await markFailed(tranId, 'checkout page unavailable').catch(() => {});
      throw new ApiError(
        502,
        'The payment gateway checkout is temporarily unavailable — please try again'
      );
    }
    return { tranId, redirectUrl };
  }

  // The gateway rejected the session (bad amount, bad credentials, …).
  await markFailed(tranId, session?.failedreason || 'gateway rejected the session').catch(() => {});
  throw ApiError.badRequest(
    session?.failedreason || 'Payment gateway rejected the payment request'
  );
}

/** pending → failed (never downgrades a paid transaction). */
async function markFailed(tranId, reason) {
  await ensureIndexes();
  await transactionsCollection().updateOne(
    { tranId, status: 'pending' },
    { $set: { status: 'failed', failedReason: String(reason || 'failed').slice(0, 200), updatedAt: new Date() } }
  );
}

/** pending → canceled (never downgrades a paid transaction). */
async function markCanceled(tranId) {
  await ensureIndexes();
  await transactionsCollection().updateOne(
    { tranId, status: 'pending' },
    { $set: { status: 'canceled', updatedAt: new Date() } }
  );
}

/**
 * Record a VERIFIED payment — called only after validatePayment() returned
 * VALID/VALIDATED and the amounts match our own record.
 *
 * Duplicate-proof by construction:
 *   1. the funding insert is guarded by the unique `transactionId` index
 *   2. replayed callbacks find status already 'paid' and stop early
 *
 * @param {object} txn our stored transaction
 * @param {object} validation the validation API response
 * @returns {Promise<'paid'|'already-paid'>}
 */
async function markPaid(txn, validation) {
  await ensureIndexes();

  // Cross-check the gateway's answer against OUR record — the browser only
  // supplies the val_id, and every field it reports must line up (req: never
  // trust frontend responses).
  if (validation.tran_id && validation.tran_id !== txn.tranId) {
    throw ApiError.badRequest('Validation transaction id does not match');
  }

  const now = new Date();

  // 1. Funding record first (idempotent — unique index absorbs replays).
  try {
    await fundingCollection().insertOne({
      transactionId: txn.tranId,
      userId: txn.userId,
      name: txn.userName,
      userEmail: txn.userEmail,
      amount: txn.amount,
      currency: txn.currency,
      status: 'verified',
      date: now,
      createdAt: now,
    });
  } catch (err) {
    if (err?.code !== 11000) throw err; // duplicate → already recorded, fine
  }

  // 2. Flip the attempt to paid (any current status — the gateway's word wins
  //    over a stale local 'failed'/'canceled'; $ne:'paid' keeps replays cheap).
  const res = await transactionsCollection().updateOne(
    { tranId: txn.tranId, status: { $ne: 'paid' } },
    { $set: { status: 'paid', valId: validation.val_id || null, paidAt: now, updatedAt: now } }
  );
  return res.modifiedCount === 1 ? 'paid' : 'already-paid';
}

/**
 * Validate a val_id against OUR transaction and record it when it checks out.
 *
 * @param {string} tranId
 * @param {string} valId
 * @returns {Promise<'paid'|'already-paid'|'rejected'>}
 */
async function verifyValId(tranId, valId) {
  const txn = await transactionsCollection().findOne({ tranId });
  if (!txn) return 'rejected';
  if (txn.status === 'paid') return 'already-paid';

  const validation = await ssl.validatePayment(valId);
  if (!validation || !ssl.isPaidStatus(validation.status)) {
    // Unreachable gateway, INVALID_TRANSACTION, UNATTEMPTED, FAILED … —
    // anything but a verified payment is recorded as failed (never saved).
    if (validation && ['FAILED', 'INVALID_TRANSACTION'].includes(validation.status)) {
      await markFailed(tranId, `validation said ${validation.status}`);
    }
    return 'rejected';
  }

  // Gateway says paid — now the money must match OUR record exactly.
  const gatewayAmount = normalizeAmount(validation.amount);
  if (gatewayAmount !== txn.amount || (validation.currency && validation.currency !== txn.currency)) {
    await markFailed(tranId, 'amount/currency mismatch between gateway and record');
    return 'rejected';
  }

  try {
    return await markPaid(txn, validation);
  } catch (err) {
    if (err instanceof ApiError) return 'rejected';
    throw err;
  }
}

/**
 * Browser landed on a success/fail/cancel callback.
 *
 * success → requires val_id + validation API confirmation (never trust the URL)
 * fail    → if a val_id arrives and validates, trust the gateway; else failed
 * cancel  → canceled (a paid transaction stays paid — money moved)
 *
 * @returns {Promise<{status:'success'|'failed'|'canceled'|'invalid'}>}
 */
async function handleBrowserCallback(kind, query = {}) {
  const tranId = typeof query.tran_id === 'string' ? query.tran_id.trim() : '';
  const valId = typeof query.val_id === 'string' ? query.val_id.trim() : '';

  const txn = tranId ? await transactionsCollection().findOne({ tranId }) : null;
  if (!txn) return { status: 'invalid' }; // unknown / crafted transaction id
  if (txn.status === 'paid') return { status: 'success' }; // replay → same answer, no writes

  if (kind === 'cancel') {
    await markCanceled(tranId);
    return { status: 'canceled' };
  }

  if (kind === 'fail') {
    if (valId) {
      const result = await verifyValId(tranId, valId);
      if (result === 'paid' || result === 'already-paid') return { status: 'success' };
    }
    await markFailed(tranId, 'gateway reported failure');
    return { status: 'failed' };
  }

  // kind === 'success' — the only path that can create a funding record.
  if (!valId) return { status: 'invalid' }; // no validation id → never trust
  const result = await verifyValId(tranId, valId);
  if (result === 'paid' || result === 'already-paid') return { status: 'success' };
  return { status: 'invalid' };
}

/**
 * IPN (server-to-server). The payload itself is never trusted: the val_id is
 * re-checked with the validation API before anything is written, and replays
 * are absorbed by the paid-guard + unique index (duplicate prevention).
 *
 * @param {object} body form-encoded IPN payload
 * @returns {Promise<{outcome:string}>}
 */
async function handleIpn(body = {}) {
  const tranId = typeof body.tran_id === 'string' ? body.tran_id.trim() : '';
  const valId = typeof body.val_id === 'string' ? body.val_id.trim() : '';
  if (!tranId || !valId) return { outcome: 'ignored' };

  const txn = await transactionsCollection().findOne({ tranId });
  if (!txn) return { outcome: 'unknown-transaction' };
  if (txn.status === 'paid') return { outcome: 'already-verified' };

  const result = await verifyValId(tranId, valId);
  if (result === 'paid') return { outcome: 'verified' };
  if (result === 'already-paid') return { outcome: 'already-verified' };
  return { outcome: 'unverified' };
}

/**
 * Public funding table — verified records only, sanitized projection
 * (no userId / userEmail ever leaves the server).
 *
 * @param {{page?:number, limit?:number}} query
 * @returns {Promise<{records:object[], meta:object}>}
 */
async function listFunding(query = {}) {
  const db = mongoose.connection.db;
  if (!db) throw ApiError.internal('Database is not connected');

  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, Number.parseInt(query.limit, 10) || 50));
  const filter = {};

  const [total, amountRow, rows] = await Promise.all([
    fundingCollection().countDocuments(filter),
    fundingCollection()
      .aggregate([{ $group: { _id: null, total: { $sum: '$amount' } } }])
      .toArray(),
    fundingCollection()
      .find(filter, {
        projection: { _id: 0, transactionId: 1, name: 1, amount: 1, currency: 1, status: 1, date: 1 },
      })
      .sort({ date: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .toArray(),
  ]);

  return {
    records: rows,
    meta: {
      page,
      limit,
      total,
      totalAmount: amountRow[0]?.total || 0,
    },
  };
}

/**
 * Sum of all VERIFIED funding — feeds the dashboard/home counters
 * (admin + volunteer dashboards must show the total verified amount).
 *
 * @returns {Promise<number>}
 */
async function totalVerifiedFunding() {
  const db = mongoose.connection.db;
  if (!db) throw ApiError.internal('Database is not connected');
  const [row] = await fundingCollection()
    .aggregate([{ $group: { _id: null, total: { $sum: '$amount' } } }])
    .toArray();
  return row?.total || 0;
}

module.exports = {
  CURRENCY,
  MIN_AMOUNT,
  MAX_AMOUNT,
  TX_STATUSES,
  isConfigured,
  initializePayment,
  handleBrowserCallback,
  handleIpn,
  listFunding,
  totalVerifiedFunding,
  // exported for the integration suite's assertions
  transactionsCollection,
  fundingCollection,
  ensureIndexes,
};
