/**
 * SSLCommerz payments integration suite — requirement: test successful,
 * failed, canceled, invalid and duplicate payment scenarios.
 *
 * Self-contained: it spawns its own infrastructure instead of touching the
 * developer's live server on :5000 or the real sandbox:
 *
 *   :free   mock SSLCommerz gateway (official v4 paths:
 *           /gwprocess/v4/api.php + /validator/api/validationserverAPI.php)
 *   :free   API instance pointed at the mock (store testbox/qwerty)
 *   :free   API instance with EMPTY store credentials → 503 not configured
 *
 * The mock validator answers from the val_id itself, which the suite crafts
 * as `<VERDICT>-<tranId>-<amount>` (tranIds contain no dashes):
 *   VALID / VALIDATED   → paid
 *   MISMATCH            → VALID but for the wrong amount (tamper check)
 *   FOREIGN             → VALID but for a different transaction id
 *   FAILED / INVALID / UNATTEMPTED → the matching non-paid statuses
 *
 * Coverage:
 *   - initiate: 401 unauthenticated · 400 validation (missing / non-numeric /
 *     bounds 10–500000 / boundaries) · 201 + unique tranIds + hosted-checkout
 *     URL + BDT currency + callback URLs + payer identity from the JWT
 *   - success: 302 → /funding?payment=success · transaction paid · funding
 *     record fields · public list excludes userId/userEmail
 *   - duplicate: replayed success callback + replayed IPN → ONE record
 *   - IPN: server-to-server verification records the payment · ignored without
 *     val_id · unknown transaction
 *   - fail / cancel: 302 + status + NO funding record · a VALID payment is
 *     recorded even when the browser lands on the fail URL · cancel after
 *     paid stays paid
 *   - invalid: missing val_id · INVALID_TRANSACTION · UNATTEMPTED · FAILED ·
 *     amount mismatch · foreign tran_id · unknown tran_id → never saved
 *   - stats: dashboard + home totalFunding === baseline + verified sum
 *   - 503 when store credentials are absent
 *
 * Cleanup runs at the START (stale records from a crashed run, including the
 * client e2e-funding seeds) and at the END, so the stats/public suites that
 * assert totalFunding === 0 keep passing in any order.
 */
import http from 'node:http';
import net from 'node:net';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const results = [];

function check(name, condition, detail = '') {
  results.push({ name, ok: !!condition, detail });
  console.log(`${condition ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
}

const { createRequire } = await import('module');
const require = createRequire(import.meta.url); // anchored here → server/node_modules
const mongoose = require('mongoose');
const { ensureResolvableDns } = require('../src/config/dns.js');
await ensureResolvableDns(); // same resolver fix the server applies
await mongoose.connect(process.env.DATABASE_URI);
const db = mongoose.connection.db;

const SERVER_JS = fileURLToPath(new URL('../server.js', import.meta.url));
const SUITE_EMAIL_REGEX = '^pay-.*@test\\.dev$';
const E2E_SEED_REGEX = '^E2EFUND';

const txCol = () => db.collection('payment_transactions');
const fuCol = () => db.collection('funding');

/** Remove everything this suite (or a crashed previous run) ever wrote. */
async function cleanupSuiteRecords() {
  const [txRes, fuRes] = await Promise.all([
    txCol().deleteMany({ userEmail: { $regex: SUITE_EMAIL_REGEX } }),
    fuCol().deleteMany({
      $or: [
        { userEmail: { $regex: SUITE_EMAIL_REGEX } },
        { transactionId: { $regex: E2E_SEED_REGEX } },
      ],
    }),
  ]);
  return txRes.deletedCount + fuRes.deletedCount;
}

/** Sum of verified funding created by this suite's users. */
async function suiteFundingSum() {
  const rows = await fuCol().find({ userEmail: { $regex: SUITE_EMAIL_REGEX } }).toArray();
  return rows.reduce((sum, row) => sum + row.amount, 0);
}

// ── HTTP helpers ─────────────────────────────────────────────────────────────
function makeApi(base) {
  return async function api(path, { method = 'GET', body, token, headers = {}, form, raw = false } = {}) {
    const h = { ...headers };
    if (body) h['Content-Type'] = 'application/json';
    if (form) h['Content-Type'] = 'application/x-www-form-urlencoded';
    if (token) h['Authorization'] = `Bearer ${token}`;
    const res = await fetch(base + path, {
      method,
      headers: h,
      body: body ? JSON.stringify(body) : form ? new URLSearchParams(form).toString() : undefined,
      redirect: raw ? 'manual' : 'follow',
    });
    let json = null;
    try { json = await res.json(); } catch { /* non-JSON body */ }
    return { status: res.status, json, headers: res.headers, location: res.headers.get('location') };
  };
}

/** Ask the OS for a currently-free port (avoids clashes with stale runs). */
function freePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.listen(0, '127.0.0.1', () => {
      const { port } = srv.address();
      srv.close(() => resolve(port));
    });
    srv.on('error', reject);
  });
}

async function waitHealth(base, label, timeoutMs = 30000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`${base}/api/health`);
      if (res.ok) return;
    } catch { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`API instance for ${label} never became healthy at ${base}`);
}

// ── Mock SSLCommerz gateway ──────────────────────────────────────────────────
const mockState = { lastInit: null };

const mock = http.createServer((req, res) => {
  const chunks = [];
  req.on('data', (c) => chunks.push(c));
  req.on('end', () => {
    const url = new URL(req.url, 'http://127.0.0.1');
    res.setHeader('Content-Type', 'application/json');

    if (url.pathname === '/gwprocess/v4/api.php') {
      const body = new URLSearchParams(Buffer.concat(chunks).toString('utf8'));
      mockState.lastInit = body;
      const storeId = body.get('store_id');
      const storePass = body.get('store_passwd');
      const amount = Number(body.get('total_amount'));
      const tranId = body.get('tran_id');
      if (storeId !== 'testbox' || storePass !== 'qwerty') {
        res.end(JSON.stringify({ status: 'FAILED', failedreason: 'Invalid store credentials' }));
        return;
      }
      if (!Number.isFinite(amount) || amount < 10 || amount > 500000 || !tranId) {
        res.end(JSON.stringify({ status: 'FAILED', failedreason: 'Amount must be between 10.00 and 500000.00 BDT' }));
        return;
      }
      const checkout = `http://127.0.0.1:${mock.address().port}/checkout?tran_id=${encodeURIComponent(tranId)}`;
      res.end(JSON.stringify({
        status: 'SUCCESS',
        sessionkey: 'MOCKSESSIONKEY',
        redirectGatewayURL: checkout,
        GatewayPageURL: checkout,
      }));
      return;
    }

    if (url.pathname === '/validator/api/validationserverAPI.php') {
      const valId = url.searchParams.get('val_id') || '';
      if (
        url.searchParams.get('store_id') !== 'testbox' ||
        url.searchParams.get('store_passwd') !== 'qwerty'
      ) {
        res.end(JSON.stringify({ status: 'FAILED', failedreason: 'Invalid store credentials' }));
        return;
      }
      const [verdict, tranId, amountStr] = valId.split('-');
      const base = { val_id: valId, tran_id: tranId, currency: 'BDT' };
      switch (verdict) {
        case 'VALID':
        case 'VALIDATED':
          res.end(JSON.stringify({ ...base, status: verdict, amount: amountStr || '0.00' }));
          return;
        case 'MISMATCH': // VALID but for an amount we never charged
          res.end(JSON.stringify({ ...base, status: 'VALID', amount: '999999.00' }));
          return;
        case 'FOREIGN': // VALID but for somebody else's transaction
          res.end(JSON.stringify({ ...base, status: 'VALID', tran_id: 'TXNFOREIGN00000000', amount: amountStr || '0.00' }));
          return;
        case 'FAILED':
          res.end(JSON.stringify({ ...base, status: 'FAILED' }));
          return;
        case 'UNATTEMPTED':
          res.end(JSON.stringify({ ...base, status: 'UNATTEMPTED' }));
          return;
        default:
          res.end(JSON.stringify({ ...base, status: 'INVALID_TRANSACTION' }));
          return;
      }
    }

    res.statusCode = 404;
    res.end(JSON.stringify({ error: 'not found' }));
  });
});

// ── Setup ────────────────────────────────────────────────────────────────────
console.log('── Setup ──');
const removed = await cleanupSuiteRecords();
if (removed > 0) console.log(`setup: removed ${removed} stale record(s) from a previous run`);

const mockPort = await freePort();
await new Promise((resolve) => mock.listen(mockPort, '127.0.0.1', resolve));
const MOCK = `http://127.0.0.1:${mockPort}`;
console.log(`mock SSLCommerz gateway → ${MOCK}`);

const apiPort = await freePort();
const api = spawn(process.execPath, [SERVER_JS], {
  cwd: process.cwd(),
  env: {
    ...process.env,
    PORT: String(apiPort),
    SSLCOMMERZ_BASE_URL: MOCK,
    SSLCOMMERZ_STORE_ID: 'testbox',
    SSLCOMMERZ_STORE_PASSWORD: 'qwerty',
    APP_BASE_URL: 'http://localhost:3001',
    LOG_LEVEL: 'error',
  },
  stdio: ['ignore', 'pipe', 'pipe'],
});
const apiLogs = [];
api.stdout.on('data', (c) => apiLogs.push(String(c)));
api.stderr.on('data', (c) => apiLogs.push(String(c)));

const ncPort = await freePort();
const ncApi = spawn(process.execPath, [SERVER_JS], {
  cwd: process.cwd(),
  env: {
    ...process.env,
    PORT: String(ncPort),
    // A space trims to "" in env.read() → credentials absent → 503.
    SSLCOMMERZ_BASE_URL: MOCK,
    SSLCOMMERZ_STORE_ID: ' ',
    SSLCOMMERZ_STORE_PASSWORD: ' ',
    APP_BASE_URL: 'http://localhost:3001',
    LOG_LEVEL: 'error',
  },
  stdio: ['ignore', 'pipe', 'pipe'],
});
const ncLogs = [];
ncApi.stdout.on('data', (c) => ncLogs.push(String(c)));
ncApi.stderr.on('data', (c) => ncLogs.push(String(c)));

try {
  await waitHealth(`http://127.0.0.1:${apiPort}`, 'configured');
  await waitHealth(`http://127.0.0.1:${ncPort}`, 'not-configured');
} catch (err) {
  console.error(err.message);
  console.error('--- configured instance logs ---\n' + apiLogs.join(''));
  console.error('--- not-configured instance logs ---\n' + ncLogs.join(''));
  api.kill();
  ncApi.kill();
  mock.close();
  await mongoose.disconnect();
  process.exit(1);
}

const BASE = `http://127.0.0.1:${apiPort}`;
const NC_BASE = `http://127.0.0.1:${ncPort}`;
const call = makeApi(BASE);
const ncCall = makeApi(NC_BASE);
console.log(`configured API → ${BASE} (gateway ${MOCK})`);
console.log(`no-creds API   → ${NC_BASE}`);

const stamp = Date.now();
const PASSWORD = 'password123';

/** Register a user against one of the spawned instances, promote, log in. */
async function makeUser(apiBase, label, role = 'donor') {
  const fn = apiBase === BASE ? call : ncCall;
  const email = `pay-${label}-${stamp}@test.dev`;
  const reg = await fn('/api/v1/auth/register', {
    method: 'POST',
    body: { name: `Pay ${label}`, email, password: PASSWORD, bloodGroup: 'O+', district: 'Dhaka', upazila: 'Mirpur' },
  });
  if (reg.status !== 201) throw new Error(`setup register failed for ${label}: ${reg.status} ${JSON.stringify(reg.json)}`);
  const id = reg.json.data.user.id;
  if (role !== 'donor') {
    await db.collection('user').updateOne({ _id: new mongoose.Types.ObjectId(id) }, { $set: { role } });
  }
  const login = await fn('/api/v1/auth/login', { method: 'POST', body: { email, password: PASSWORD } });
  if (login.status !== 200) throw new Error(`setup login failed for ${label}: ${login.status}`);
  return { id, email, name: `Pay ${label}`, token: login.json.data.token };
}

const donor = await makeUser(BASE, 'don');
const admin = await makeUser(BASE, 'adm', 'admin');
console.log(`setup: donor + admin registered against ${BASE}`);

/** Unique val_id the mock gateway understands: <VERDICT>-<tranId>-<amount>. */
const valIdFor = (verdict, tranId, amount) => `${verdict}-${tranId}-${Number(amount).toFixed(2)}`;

/** Start a payment and return { tranId, redirectUrl }. */
async function initiate(amount, token = donor.token) {
  const res = await call('/api/v1/funding/payments/initiate', {
    method: 'POST',
    token,
    body: { amount },
  });
  if (res.status !== 201) throw new Error(`initiate(${amount}) failed: ${res.status} ${JSON.stringify(res.json)}`);
  return res.json.data;
}

const EXPECTED_REDIRECT = (status, tranId) =>
  `http://localhost:3001/funding?payment=${status}&tran_id=${tranId}`;

// Baseline BEFORE this suite adds anything (stale foreign records stay put).
const baselineRow = await fuCol().aggregate([{ $group: { _id: null, total: { $sum: '$amount' } } }]).toArray();
const baselineTotal = baselineRow[0]?.total || 0;

// ── A. Initiate: access control + validation ─────────────────────────────────
console.log('\n── A. Initiate: access + validation ──');
const noAuth = await call('/api/v1/funding/payments/initiate', { method: 'POST', body: { amount: 50 } });
check('initiate without a token → 401', noAuth.status === 401, `got ${noAuth.status}`);

const noAmount = await call('/api/v1/funding/payments/initiate', { method: 'POST', token: donor.token, body: {} });
check('missing amount → 400', noAmount.status === 400, `got ${noAmount.status}`);

const nanAmount = await call('/api/v1/funding/payments/initiate', { method: 'POST', token: donor.token, body: { amount: 'abc' } });
check('non-numeric amount → 400', nanAmount.status === 400, `got ${nanAmount.status}`);

for (const [label, amount] of [
  ['zero', 0],
  ['below minimum', 5],
  ['9.99 (boundary)', 9.99],
  ['negative', -50],
  ['500001 (boundary)', 500001],
  ['above maximum', 1000000],
]) {
  const res = await call('/api/v1/funding/payments/initiate', { method: 'POST', token: donor.token, body: { amount } });
  check(`amount ${label} (${amount}) → 400`, res.status === 400, `got ${res.status}`);
}

const stringAmount = await initiate('50');
check('numeric string amount "50" → 201 with checkout URL',
  typeof stringAmount.redirectUrl === 'string' && stringAmount.redirectUrl.startsWith(MOCK),
  JSON.stringify(stringAmount));

const minInit = await initiate(10);
check('minimum boundary 10 BDT → 201', typeof minInit.tranId === 'string', `tranId=${minInit.tranId}`);

const maxInit = await initiate(500000);
check('maximum boundary 500000 BDT → 201', typeof maxInit.tranId === 'string', `tranId=${maxInit.tranId}`);

check('every initiate gets a unique transaction id',
  new Set([stringAmount.tranId, minInit.tranId, maxInit.tranId]).size === 3);

const initPayload = mockState.lastInit;
check('init payload: currency BDT + total_amount 500000.00',
  initPayload?.get('currency') === 'BDT' && initPayload?.get('total_amount') === '500000.00',
  `currency=${initPayload?.get('currency')} amount=${initPayload?.get('total_amount')}`);
check('init payload: success/fail/cancel/ipn callback URLs point at this API',
  ['success', 'fail', 'cancel', 'ipn'].every((kind) =>
    (initPayload?.get(`${kind}_url`) || '').endsWith(`/api/v1/funding/payments/${kind}`)),
  JSON.stringify(['success', 'fail', 'cancel', 'ipn'].map((k) => initPayload?.get(`${k}_url`))));
check('init payload: payer identity comes from the JWT (cus_email)',
  initPayload?.get('cus_email') === donor.email, `got ${initPayload?.get('cus_email')}`);

const maxTx = await txCol().findOne({ tranId: maxInit.tranId });
check('transaction persisted as pending with userId + amount + currency',
  maxTx?.status === 'pending' && String(maxTx?.userId) === donor.id && maxTx?.amount === 500000 && maxTx?.currency === 'BDT',
  JSON.stringify({ status: maxTx?.status, amount: maxTx?.amount }));

// ── B. Successful payment ────────────────────────────────────────────────────
console.log('\n── B. Successful payment ──');
const paid = await initiate(50);
const paidVal = valIdFor('VALID', paid.tranId, 50);
const successRes = await call(
  `/api/v1/funding/payments/success?tran_id=${paid.tranId}&val_id=${encodeURIComponent(paidVal)}`,
  { raw: true }
);
check('success callback → 302 to /funding?payment=success',
  successRes.status === 302 && successRes.location === EXPECTED_REDIRECT('success', paid.tranId),
  `status=${successRes.status} location=${successRes.location}`);

const paidTx = await txCol().findOne({ tranId: paid.tranId });
check('transaction marked paid with the validation id stored',
  paidTx?.status === 'paid' && paidTx?.valId === paidVal,
  JSON.stringify({ status: paidTx?.status, valId: paidTx?.valId }));

const paidRecord = await fuCol().findOne({ transactionId: paid.tranId });
check('funding record saved with userId, donor name, amount, status, date',
  !!paidRecord &&
    String(paidRecord.userId) === donor.id &&
    paidRecord.name === donor.name &&
    paidRecord.amount === 50 &&
    paidRecord.currency === 'BDT' &&
    paidRecord.status === 'verified' &&
    paidRecord.date instanceof Date,
  JSON.stringify(paidRecord && { userId: String(paidRecord.userId), name: paidRecord.name, amount: paidRecord.amount, status: paidRecord.status }));

const listRes = await call('/api/v1/funding');
check('public funding list 200 with envelope + meta',
  listRes.status === 200 && listRes.json?.success === true && Array.isArray(listRes.json?.data?.funding) && typeof listRes.json?.meta?.totalAmount === 'number');
check('verified record appears in the public table',
  listRes.json?.data?.funding.some((r) => r.transactionId === paid.tranId && r.amount === 50 && r.status === 'verified'));
check('public list never exposes userId or userEmail',
  listRes.json?.data?.funding.every((r) => !('userId' in r) && !('userEmail' in r)));

// ── C. Duplicate prevention + IPN ────────────────────────────────────────────
console.log('\n── C. Duplicate prevention + IPN ──');
const replay = await call(
  `/api/v1/funding/payments/success?tran_id=${paid.tranId}&val_id=${encodeURIComponent(paidVal)}`,
  { raw: true }
);
check('replayed success callback → same 302 success (idempotent)',
  replay.status === 302 && replay.location === EXPECTED_REDIRECT('success', paid.tranId),
  `status=${replay.status} location=${replay.location}`);
check('replay did NOT duplicate the funding record',
  (await fuCol().countDocuments({ transactionId: paid.tranId })) === 1);

const dupIpn = await call('/api/v1/funding/payments/ipn', {
  method: 'POST',
  form: { tran_id: paid.tranId, val_id: paidVal, status: 'VALID', amount: '50.00' },
});
check('duplicate IPN → 200 already-verified',
  dupIpn.status === 200 && dupIpn.json?.data?.outcome === 'already-verified',
  JSON.stringify(dupIpn.json));
check('duplicate IPN still did NOT create a second record',
  (await fuCol().countDocuments({ transactionId: paid.tranId })) === 1);

const ipnPaid = await initiate(250);
const ipnVal = valIdFor('VALID', ipnPaid.tranId, 250);
const ipnRes = await call('/api/v1/funding/payments/ipn', {
  method: 'POST',
  form: { tran_id: ipnPaid.tranId, val_id: ipnVal, status: 'VALID', amount: '250.00' },
});
check('IPN for a pending transaction → 200 verified + record created',
  ipnRes.status === 200 && ipnRes.json?.data?.outcome === 'verified' &&
    (await fuCol().countDocuments({ transactionId: ipnPaid.tranId })) === 1,
  JSON.stringify(ipnRes.json));

const ipnReplay = await call('/api/v1/funding/payments/ipn', {
  method: 'POST',
  form: { tran_id: ipnPaid.tranId, val_id: ipnVal, status: 'VALID' },
});
check('IPN replay → already-verified, still one record',
  ipnReplay.json?.data?.outcome === 'already-verified' &&
    (await fuCol().countDocuments({ transactionId: ipnPaid.tranId })) === 1);

const ipnNoVal = await initiate(60);
const ipnNoValRes = await call('/api/v1/funding/payments/ipn', {
  method: 'POST',
  form: { tran_id: ipnNoVal.tranId, status: 'VALID' },
});
check('IPN without val_id → ignored, nothing recorded',
  ipnNoValRes.json?.data?.outcome === 'ignored' &&
    (await txCol().findOne({ tranId: ipnNoVal.tranId }))?.status === 'pending' &&
    (await fuCol().countDocuments({ transactionId: ipnNoVal.tranId })) === 0);

const ipnUnknown = await call('/api/v1/funding/payments/ipn', {
  method: 'POST',
  form: { tran_id: 'TXNDOESNOTEXIST000', val_id: 'VALID-TXNDOESNOTEXIST000-10.00' },
});
check('IPN for an unknown transaction → unknown-transaction, no crash',
  ipnUnknown.status === 200 && ipnUnknown.json?.data?.outcome === 'unknown-transaction',
  JSON.stringify(ipnUnknown.json));

// ── D. Failed payment ────────────────────────────────────────────────────────
console.log('\n── D. Failed payment ──');
const failed = await initiate(100);
const failRes = await call(`/api/v1/funding/payments/fail?tran_id=${failed.tranId}`, { raw: true });
check('fail callback → 302 to /funding?payment=failed',
  failRes.status === 302 && failRes.location === EXPECTED_REDIRECT('failed', failed.tranId),
  `status=${failRes.status} location=${failRes.location}`);
check('failed transaction: status failed, NO funding record',
  (await txCol().findOne({ tranId: failed.tranId }))?.status === 'failed' &&
    (await fuCol().countDocuments({ transactionId: failed.tranId })) === 0);

const failButValid = await initiate(75);
const failButValidVal = valIdFor('VALID', failButValid.tranId, 75);
const failButValidRes = await call(
  `/api/v1/funding/payments/fail?tran_id=${failButValid.tranId}&val_id=${encodeURIComponent(failButValidVal)}`,
  { raw: true }
);
check('fail URL + VALID val_id → validation wins, recorded as success',
  failButValidRes.status === 302 && failButValidRes.location === EXPECTED_REDIRECT('success', failButValid.tranId) &&
    (await fuCol().countDocuments({ transactionId: failButValid.tranId })) === 1,
  `location=${failButValidRes.location}`);

// ── E. Canceled payment ──────────────────────────────────────────────────────
console.log('\n── E. Canceled payment ──');
const canceled = await initiate(100);
const cancelRes = await call(`/api/v1/funding/payments/cancel?tran_id=${canceled.tranId}`, { raw: true });
check('cancel callback → 302 to /funding?payment=canceled',
  cancelRes.status === 302 && cancelRes.location === EXPECTED_REDIRECT('canceled', canceled.tranId),
  `status=${cancelRes.status} location=${cancelRes.location}`);
check('canceled transaction: status canceled, NO funding record',
  (await txCol().findOne({ tranId: canceled.tranId }))?.status === 'canceled' &&
    (await fuCol().countDocuments({ transactionId: canceled.tranId })) === 0);

const cancelAfterPaid = await call(
  `/api/v1/funding/payments/cancel?tran_id=${paid.tranId}&val_id=${encodeURIComponent(paidVal)}`,
  { raw: true }
);
check('cancel AFTER paid → stays success (paid is terminal)',
  cancelAfterPaid.status === 302 && cancelAfterPaid.location === EXPECTED_REDIRECT('success', paid.tranId) &&
    (await txCol().findOne({ tranId: paid.tranId }))?.status === 'paid' &&
    (await fuCol().countDocuments({ transactionId: paid.tranId })) === 1,
  `location=${cancelAfterPaid.location}`);

// ── F. Invalid payments — never saved ────────────────────────────────────────
console.log('\n── F. Invalid payments (never trusted, never saved) ──');

async function expectInvalid(label, { verdict, expectTxStatus, amount = 60, useTranId = null }) {
  const tx = await initiate(amount);
  const target = useTranId || tx.tranId;
  const valId = verdict ? valIdFor(verdict, target, amount) : null;
  const query = `tran_id=${target}${valId ? `&val_id=${encodeURIComponent(valId)}` : ''}`;
  const res = await call(`/api/v1/funding/payments/success?${query}`, { raw: true });
  const stored = await txCol().findOne({ tranId: tx.tranId });
  const recordCount = await fuCol().countDocuments({ transactionId: tx.tranId });
  check(`${label} → 302 invalid, not paid, no funding record`,
    res.status === 302 && res.location === EXPECTED_REDIRECT('invalid', target) &&
      stored?.status !== 'paid' && recordCount === 0,
    `location=${res.status === 302 ? res.location : `HTTP ${res.status}`} tx=${stored?.status}`);
  if (expectTxStatus) {
    check(`${label} → transaction left as "${expectTxStatus}"`,
      (await txCol().findOne({ tranId: tx.tranId }))?.status === expectTxStatus);
  }
}

await expectInvalid('success without val_id', { verdict: null, expectTxStatus: 'pending' });
await expectInvalid('INVALID_TRANSACTION val_id', { verdict: 'INVALID', expectTxStatus: 'failed' });
await expectInvalid('UNATTEMPTED val_id', { verdict: 'UNATTEMPTED', expectTxStatus: 'pending' });
await expectInvalid('FAILED val_id', { verdict: 'FAILED', expectTxStatus: 'failed' });
await expectInvalid('VALID val_id with wrong amount (tamper)', { verdict: 'MISMATCH', expectTxStatus: 'failed' });
await expectInvalid('VALID val_id for a foreign transaction', { verdict: 'FOREIGN', expectTxStatus: 'pending' });

const unknownTx = await call(
  `/api/v1/funding/payments/success?tran_id=TXNNEVERCREATED0000&val_id=${encodeURIComponent('VALID-TXNNEVERCREATED0000-60.00')}`,
  { raw: true }
);
check('unknown transaction id → 302 invalid, no crash',
  unknownTx.status === 302 && unknownTx.location === EXPECTED_REDIRECT('invalid', 'TXNNEVERCREATED0000'),
  `status=${unknownTx.status} location=${unknownTx.location}`);

// ── G. Dashboards show the total verified funding ────────────────────────────
console.log('\n── G. Dashboard / public totals ──');
const expectedTotal = baselineTotal + (await suiteFundingSum());

const dash = await call('/api/v1/stats/dashboard', { token: admin.token });
check('admin dashboard totalFunding === baseline + verified sum',
  dash.json?.data?.totalFunding === expectedTotal,
  `got ${dash.json?.data?.totalFunding}, expected ${expectedTotal} (baseline ${baselineTotal})`);

const home = await call('/api/v1/stats/home');
check('public home totalFunding matches the verified sum',
  home.json?.data?.totalFunding === expectedTotal,
  `got ${home.json?.data?.totalFunding}, expected ${expectedTotal}`);

const listMeta = await call('/api/v1/funding');
check('funding list meta.totalAmount matches the verified sum',
  listMeta.json?.meta?.totalAmount === expectedTotal,
  `got ${listMeta.json?.meta?.totalAmount}, expected ${expectedTotal}`);
check('every listed record carries status verified',
  listMeta.json?.data?.funding.every((r) => r.status === 'verified'));

// ── H. Not configured ────────────────────────────────────────────────────────
console.log('\n── H. Missing gateway credentials ──');
const ncUser = await makeUser(NC_BASE, 'nc');
const ncInit = await ncCall('/api/v1/funding/payments/initiate', {
  method: 'POST',
  token: ncUser.token,
  body: { amount: 50 },
});
check('initiate without store credentials → 503',
  ncInit.status === 503 && /not configured/i.test(ncInit.json?.message || ''),
  `got ${ncInit.status}: ${ncInit.json?.message}`);

// ── Cleanup + verification ───────────────────────────────────────────────────
console.log('\n── Cleanup ──');
const cleaned = await cleanupSuiteRecords();
check('suite records removed at the end', cleaned > 0, `removed ${cleaned}`);
check('no suite funding records remain',
  (await fuCol().countDocuments({ userEmail: { $regex: SUITE_EMAIL_REGEX } })) === 0);
const afterList = await call('/api/v1/funding');
check('public totalAmount restored to baseline',
  afterList.json?.meta?.totalAmount === baselineTotal,
  `got ${afterList.json?.meta?.totalAmount}, baseline ${baselineTotal}`);

// ── Summary ──────────────────────────────────────────────────────────────────
const failedChecks = results.filter((r) => !r.ok);
console.log('\n============================================================');
console.log(`TOTAL: ${results.length}  PASS: ${results.length - failedChecks.length}  FAIL: ${failedChecks.length}`);
if (failedChecks.length) {
  console.log('Failed:');
  for (const f of failedChecks) console.log(`  ✗ ${f.name}${f.detail ? ` — ${f.detail}` : ''}`);
}

api.kill();
ncApi.kill();
mock.close();
await mongoose.disconnect();
process.exit(failedChecks.length ? 1 : 0);
