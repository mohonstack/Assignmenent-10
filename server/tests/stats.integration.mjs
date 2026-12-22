/**
 * Dashboard stats integration test suite — runs against the live server on :5000.
 * Usage: cd server && npm start   (other terminal) && npm run test:stats
 *
 * Covers GET /api/v1/stats/dashboard:
 *   - access: unauthenticated 401 · donor 403 · admin 200 · volunteer 200
 *   - payload: three totals + requestsByStatus + donorsByBloodGroup
 *   - consistency: status counts sum to the request total, blood-group
 *     counts never exceed the donor total, funding is the verified sum
 *     (matches the DB even when it already holds real verified payments).
 */
const BASE = 'http://localhost:5000';
const results = [];

function check(name, condition, detail = '') {
  results.push({ name, ok: !!condition, detail });
  console.log(`${condition ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
}

async function api(path, { method = 'GET', body, token, headers = {} } = {}) {
  const h = { ...headers };
  if (body) h['Content-Type'] = 'application/json';
  if (token) h['Authorization'] = `Bearer ${token}`;
  const res = await fetch(BASE + path, {
    method,
    headers: h,
    body: body ? JSON.stringify(body) : undefined,
  });
  let json = null;
  try { json = await res.json(); } catch { /* non-JSON */ }
  return { status: res.status, json, headers: res.headers };
}

const stamp = Date.now();
const PASSWORD = 'password123';

/** Register a user (always donor/active), optionally promote via DB, then log in. */
async function makeUser(db, label, role = 'donor') {
  const email = `stats-${label}-${stamp}@test.dev`;
  const reg = await api('/api/v1/auth/register', {
    method: 'POST',
    body: { name: `Stats ${label}`, email, password: PASSWORD, bloodGroup: 'O+', district: 'Dhaka', upazila: 'Mirpur' },
  });
  if (reg.status !== 201) throw new Error(`setup register failed for ${label}: ${reg.status} ${JSON.stringify(reg.json)}`);
  const id = reg.json.data.user.id;
  if (role !== 'donor') {
    await db.collection('user').updateOne(
      { _id: new mongoose.Types.ObjectId(id) },
      { $set: { role } }
    );
  }
  const login = await api('/api/v1/auth/login', { method: 'POST', body: { email, password: PASSWORD } });
  if (login.status !== 200) throw new Error(`setup login failed for ${label}: ${login.status}`);
  return { id, email, token: login.json.data.token };
}

function payload(overrides = {}) {
  return {
    requesterName: 'Stats Donor',
    recipientName: 'Stat Recipient',
    recipientDistrict: 'Dhaka',
    recipientUpazila: 'Mirpur',
    hospitalName: 'Stats Hospital',
    fullAddress: 'House 1, Road 1, Mirpur, Dhaka',
    bloodGroup: 'O+',
    donationDate: '2027-02-10',
    donationTime: '10:00',
    requestMessage: 'Stats suite request',
    ...overrides,
  };
}

const REQ = '/api/v1/donations/requests';
const STATS = '/api/v1/stats/dashboard';

const { createRequire } = await import('module');
const require = createRequire(import.meta.url); // anchored here → server/node_modules
const mongoose = require('mongoose');
const { ensureResolvableDns } = require('../src/config/dns.js');
await ensureResolvableDns(); // same resolver fix the server applies
await mongoose.connect(process.env.DATABASE_URI);
const db = mongoose.connection;

// ── Setup ────────────────────────────────────────────────────────────────────
console.log('── Setup ──');
const admin = await makeUser(db, 'adm', 'admin');
const volunteer = await makeUser(db, 'vol', 'volunteer');
const donor = await makeUser(db, 'don');

const created = [];
for (let i = 0; i < 2; i += 1) {
  const res = await api(REQ, { method: 'POST', token: donor.token, body: payload({ donationDate: `2027-03-0${i + 1}` }) });
  if (res.status !== 201) throw new Error(`setup create failed: ${res.status} ${JSON.stringify(res.json)}`);
  created.push(res.json.data.request);
}
console.log(`setup: admin + volunteer + donor, ${created.length} requests created`);

// ── Access control ───────────────────────────────────────────────────────────
console.log('\n── Access control ──');
const anon = await api(STATS);
check('no token → 401', anon.status === 401, `got ${anon.status}`);

const donorRes = await api(STATS, { token: donor.token });
check('donor → 403 (stats are staff-only)', donorRes.status === 403, `got ${donorRes.status}`);

const adminRes = await api(STATS, { token: admin.token });
check('admin → 200', adminRes.status === 200, `got ${adminRes.status}`);

const volRes = await api(STATS, { token: volunteer.token });
check('volunteer → 200 (same stats as admin)', volRes.status === 200, `got ${volRes.status}`);

// ── Payload shape ────────────────────────────────────────────────────────────
console.log('\n── Payload shape ──');
const data = adminRes.json?.data || {};
check('envelope success + message', adminRes.json?.success === true && typeof adminRes.json?.message === 'string');
check('totalDonors is a non-negative integer',
  Number.isInteger(data.totalDonors) && data.totalDonors >= 1, `got ${data.totalDonors}`);
check('totalDonationRequests is a non-negative integer',
  Number.isInteger(data.totalDonationRequests) && data.totalDonationRequests >= created.length,
  `got ${data.totalDonationRequests}`);
// The dev database may already hold REAL verified payments (the developer's
// own test donations), so assert the counter equals the actual verified sum
// instead of a hard 0 — the endpoint must reflect the data that exists.
const verifiedSum =
  (
    await db
      .collection('funding')
      .aggregate([{ $match: { status: 'verified' } }, { $group: { _id: null, sum: { $sum: '$amount' } } }])
      .toArray()
  )[0]?.sum || 0;
check('totalFunding equals the verified funding sum', data.totalFunding === verifiedSum,
  `got ${data.totalFunding}, verified sum ${verifiedSum}`);

const byStatus = data.requestsByStatus || {};
const STATUS_KEYS = ['pending', 'inprogress', 'done', 'canceled'];
check('requestsByStatus has every canonical status',
  STATUS_KEYS.every((key) => Number.isInteger(byStatus[key]) && byStatus[key] >= 0),
  JSON.stringify(byStatus));
const statusSum = STATUS_KEYS.reduce((sum, key) => sum + (byStatus[key] || 0), 0);
check('status counts sum to totalDonationRequests', statusSum === data.totalDonationRequests,
  `${statusSum} vs ${data.totalDonationRequests}`);
check('our pending requests are counted', byStatus.pending >= created.length, `pending=${byStatus.pending}`);

const byGroup = data.donorsByBloodGroup || {};
const groupSum = Object.values(byGroup).reduce((sum, n) => sum + n, 0);
check('donorsByBloodGroup is an object of non-negative integers',
  typeof byGroup === 'object' && Object.values(byGroup).every((n) => Number.isInteger(n) && n >= 0),
  JSON.stringify(byGroup));
check('blood-group counts never exceed the donor total', groupSum <= data.totalDonors,
  `${groupSum} vs ${data.totalDonationRequests && data.totalDonors}`);
check("our donor's O+ is counted", (byGroup['O+'] || 0) >= 1, `O+ = ${byGroup['O+']}`);

// ── Volunteer gets the exact same numbers ────────────────────────────────────
console.log('\n── Volunteer parity ──');
const volData = volRes.json?.data || {};
check('volunteer payload matches admin payload',
  JSON.stringify(volData) === JSON.stringify(data));

// ── Summary ──────────────────────────────────────────────────────────────────
const failed = results.filter((r) => !r.ok);
console.log('\n============================================================');
console.log(`TOTAL: ${results.length}  PASS: ${results.length - failed.length}  FAIL: ${failed.length}`);
if (failed.length) {
  console.log('Failed:');
  for (const f of failed) console.log(`  ✗ ${f.name}${f.detail ? ` — ${f.detail}` : ''}`);
}
await mongoose.disconnect();
process.exit(failed.length ? 1 : 0);
