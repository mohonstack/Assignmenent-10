/**
 * Public website integration test suite — runs against the live server on :5000.
 * Usage: cd server && npm start   (other terminal) && npm run test:public
 *
 * Covers the three anonymous endpoints the website depends on:
 *   GET /api/v1/donations/requests/public
 *     - 200 without a token · pending-only rows · privacy projection
 *       (no requester identity / message / address) · bloodGroup filter ·
 *       paging · 400 on invalid input · staff list still 401
 *   GET /api/v1/donors
 *     - 200 without a token · bloodGroup required · district/upazila filters
 *       (case-insensitive but exact) · blocked donors excluded · card-only
 *       fields (no email/role/status) · paging
 *   GET /api/v1/stats/home
 *     - 200 without a token · four counters, funding matches the verified
 *       sum, pending ≤ total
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

/** Register a user (donor/active) and log in. */
async function makeUser(label, overrides = {}) {
  const email = `public-${label}-${stamp}@test.dev`;
  const reg = await api('/api/v1/auth/register', {
    method: 'POST',
    body: {
      name: `Public ${label}`,
      email,
      password: PASSWORD,
      bloodGroup: 'O+',
      district: 'Dhaka',
      upazila: 'Mirpur',
      ...overrides,
    },
  });
  if (reg.status !== 201) throw new Error(`setup register failed for ${label}: ${reg.status} ${JSON.stringify(reg.json)}`);
  const login = await api('/api/v1/auth/login', { method: 'POST', body: { email, password: PASSWORD } });
  if (login.status !== 200) throw new Error(`setup login failed for ${label}: ${login.status}`);
  return { id: reg.json.data.user.id, email, token: login.json.data.token };
}

function requestPayload(overrides = {}) {
  return {
    requesterName: 'Public Suite',
    recipientName: 'Public Recipient',
    recipientDistrict: 'Dhaka',
    recipientUpazila: 'Mirpur',
    hospitalName: 'Public Hospital',
    fullAddress: 'House 9, Road 4, Mirpur, Dhaka',
    bloodGroup: 'O+',
    donationDate: '1999-01-01',
    donationTime: '09:30',
    requestMessage: 'Public suite private message',
    ...overrides,
  };
}

const REQ = '/api/v1/donations/requests';
const PUBLIC_REQ = `${REQ}/public`;
const DONORS = '/api/v1/donors';
const HOME = '/api/v1/stats/home';

const { createRequire } = await import('module');
const require = createRequire(import.meta.url); // anchored here → server/node_modules
const mongoose = require('mongoose');
const { ensureResolvableDns } = require('../src/config/dns.js');
await ensureResolvableDns(); // same resolver fix the server applies
await mongoose.connect(process.env.DATABASE_URI);
const db = mongoose.connection;

// This suite's fixture names are unique to it. Stale rows from earlier runs
// (including crashed ones) pile up on the same soonest-first dates, so clear
// them before seeding; the end of the run purges them again.
const FIXTURE_NAMES = ['Public Recipient', 'B Minus Recipient', 'Canceled Recipient'];
const purgeFixtures = () =>
  db.collection('donation_requests').deleteMany({ recipientName: { $in: FIXTURE_NAMES } });
await purgeFixtures();

// ── Setup ────────────────────────────────────────────────────────────────────
console.log('── Setup ──');
const requester = await makeUser('req');
// Two donors used as search fixtures — the name carries the run's stamp so
// leftovers from a previous run can never satisfy (or break) an assertion.
const khulnaName = `Public Khulna Donor ${stamp}`;
const savarName = `Public Savar Donor ${stamp}`;
const khulnaDonor = await makeUser('khl', { name: khulnaName, bloodGroup: 'AB-', district: 'Khulna', upazila: 'Dumuria' });
const savarDonor = await makeUser('svr', { name: savarName, bloodGroup: 'O+', district: 'Dhaka', upazila: 'Savar' });

// Two pending requests (O+ and B-) + one canceled request that must never
// appear on the public list.
const pendingO = (await api(REQ, { method: 'POST', token: requester.token, body: requestPayload() })).json.data.request;
const pendingB = (await api(REQ, {
  method: 'POST',
  token: requester.token,
  body: requestPayload({ bloodGroup: 'B-', donationDate: '1999-01-02', recipientName: 'B Minus Recipient' }),
})).json.data.request;
const canceled = (await api(REQ, {
  method: 'POST',
  token: requester.token,
  body: requestPayload({ bloodGroup: 'A+', donationDate: '1999-01-03', recipientName: 'Canceled Recipient' }),
})).json.data.request;
const cancelRes = await api(`${REQ}/${canceled.id}/cancel`, { method: 'POST', token: requester.token });
if (cancelRes.status !== 200) throw new Error(`setup cancel failed: ${cancelRes.status}`);
console.log(`setup: 3 users, 2 pending + 1 canceled request`);

// ── GET /api/v1/donations/requests/public ────────────────────────────────────
console.log('\n── Public request list: access & envelope ──');
// The list is sorted soonest-needed first, and the shared test DB holds
// requests from every suite — the fixtures take 1999 dates so they always
// lead the page (ties break newest-first → this run's rows come first).
// limit=100 keeps room even when other suites also seed 1999-dated rows.
const list = await api(`${PUBLIC_REQ}?limit=100`);
check('no token → 200 (anonymous)', list.status === 200, `got ${list.status}`);
check('envelope success + message', list.json?.success === true && typeof list.json?.message === 'string');
check('data.requests is an array', Array.isArray(list.json?.data?.requests));
const meta = list.json?.meta || {};
check('meta has page/limit/total/totalPages integers',
  ['page', 'limit', 'total', 'totalPages'].every((key) => Number.isInteger(meta[key])),
  JSON.stringify(meta));

console.log('\n── Public request list: pending-only + privacy ──');
const rows = list.json.data.requests;
const ids = rows.map((row) => row.id);
check('our first pending request is listed', ids.includes(pendingO.id));
check('our second pending request is listed', ids.includes(pendingB.id));
check('canceled request is NOT listed', !ids.includes(canceled.id));
check('every listed row is a required display field set',
  rows.every((row) =>
    row.recipientName && row.recipientDistrict && row.bloodGroup && row.donationDate && row.donationTime));
const ALLOWED = new Set(['id', 'recipientName', 'recipientDistrict', 'recipientUpazila',
  'hospitalName', 'bloodGroup', 'donationDate', 'donationTime', 'createdAt']);
check('rows expose only the public projection',
  rows.every((row) => Object.keys(row).every((key) => ALLOWED.has(key))),
  JSON.stringify([...new Set(rows.flatMap((row) => Object.keys(row)))]));
const blob = JSON.stringify(rows);
check('no requester email anywhere in the payload', !blob.includes(requester.email));
check('no requester name / message / address in the payload',
  !blob.includes('Public Suite') && !blob.includes('private message') && !blob.includes('House 9'));
check('no requesterId / acceptedBy / donationStatus keys',
  rows.every((row) => !('requesterId' in row) && !('acceptedBy' in row) && !('donationStatus' in row)));

console.log('\n── Public request list: filters, paging, validation ──');
const filtered = await api(`${PUBLIC_REQ}?bloodGroup=B-`);
check('bloodGroup=B- → 200', filtered.status === 200, `got ${filtered.status}`);
const filteredRows = filtered.json.data.requests;
check('B- filter includes our B- request', filteredRows.some((row) => row.id === pendingB.id));
check('B- filter excludes our O+ request', !filteredRows.some((row) => row.id === pendingO.id));
check('B- filter rows are all B-', filteredRows.every((row) => row.bloodGroup === 'B-'));

const page2 = await api(`${PUBLIC_REQ}?page=2&limit=1`);
check('page=2&limit=1 → 200', page2.status === 200, `got ${page2.status}`);
check('limit=1 respected', page2.json.data.requests.length <= 1 && page2.json.meta.limit === 1,
  `rows=${page2.json.data.requests.length} limit=${page2.json.meta.limit}`);
check('meta.page echoes the requested page', page2.json.meta.page === 2);

const badGroup = await api(`${PUBLIC_REQ}?bloodGroup=Z%2B`);
check('invalid bloodGroup → 400', badGroup.status === 400, `got ${badGroup.status}`);
const badPage = await api(`${PUBLIC_REQ}?page=abc`);
check('page=abc → 400', badPage.status === 400, `got ${badPage.status}`);

const staffList = await api(REQ);
check('staff list without token still → 401 (public route did not open it)',
  staffList.status === 401, `got ${staffList.status}`);

// ── GET /api/v1/donors ───────────────────────────────────────────────────────
console.log('\n── Donor search: access & validation ──');
const anonDonors = await api(`${DONORS}?bloodGroup=AB-`);
check('no token → 200 (public)', anonDonors.status === 200, `got ${anonDonors.status}`);
const noGroup = await api(DONORS);
check('missing bloodGroup → 400', noGroup.status === 400, `got ${noGroup.status}`);
check('400 carries validation errors', Array.isArray(noGroup.json?.errors) && noGroup.json.errors.length > 0,
  JSON.stringify(noGroup.json?.errors));
const badGroupDonors = await api(`${DONORS}?bloodGroup=ZZ`);
check('invalid bloodGroup → 400', badGroupDonors.status === 400, `got ${badGroupDonors.status}`);

console.log('\n── Donor search: filters ──');
const khulna = await api(`${DONORS}?bloodGroup=AB-&district=Khulna`);
check('AB- + Khulna → 200', khulna.status === 200, `got ${khulna.status}`);
const khulnaNames = (khulna.json.data.donors || []).map((d) => d.name);
check('our Khulna donor is found', khulnaNames.includes(khulnaName), khulnaNames.join(', '));
check('our Savar donor is not in the Khulna result', !khulnaNames.includes(savarName));

const lower = await api(`${DONORS}?bloodGroup=AB-&district=khulna`);
check('lowercase district still matches (case-insensitive)',
  (lower.json.data.donors || []).some((d) => d.name === khulnaName));

const partial = await api(`${DONORS}?bloodGroup=AB-&district=Khul`);
check('partial district does NOT match (anchored exact)',
  !(partial.json.data.donors || []).some((d) => d.name === khulnaName));

const withUpazila = await api(`${DONORS}?bloodGroup=AB-&district=Khulna&upazila=Dumuria`);
check('upazila filter keeps our donor',
  (withUpazila.json.data.donors || []).some((d) => d.name === khulnaName));
const wrongUpazila = await api(`${DONORS}?bloodGroup=AB-&district=Khulna&upazila=Savar`);
check('wrong upazila excludes our donor',
  !(wrongUpazila.json.data.donors || []).some((d) => d.name === khulnaName));

const wrongGroup = await api(`${DONORS}?bloodGroup=O-&district=Khulna`);
check('wrong bloodGroup excludes our donor',
  !(wrongGroup.json.data.donors || []).some((d) => d.name === khulnaName));

const paged = await api(`${DONORS}?bloodGroup=AB-&district=Khulna&limit=1`);
check('limit=1 respected (≤1 row, meta.limit=1)',
  (paged.json.data.donors || []).length <= 1 && paged.json.meta.limit === 1);
check('donor meta has page/limit/total/totalPages integers',
  ['page', 'limit', 'total', 'totalPages'].every((key) => Number.isInteger(paged.json.meta[key])),
  JSON.stringify(paged.json.meta));

console.log('\n── Donor search: privacy ──');
const donorRows = khulna.json.data.donors || [];
const CARD_FIELDS = new Set(['name', 'avatar', 'bloodGroup', 'district', 'upazila']);
check('rows expose only the donor-card fields',
  donorRows.length > 0 && donorRows.every((row) => Object.keys(row).every((key) => CARD_FIELDS.has(key))),
  JSON.stringify([...new Set(donorRows.flatMap((row) => Object.keys(row)))]));
check('no email / role / status / id in the payload',
  !JSON.stringify(donorRows).includes('@test.dev') &&
  !JSON.stringify(donorRows).includes('"role"') &&
  !JSON.stringify(donorRows).includes('"status"'));

console.log('\n── Donor search: blocked donors disappear ──');
await db.collection('user').updateOne(
  { _id: new mongoose.Types.ObjectId(khulnaDonor.id) },
  { $set: { status: 'blocked' } }
);
const blocked = await api(`${DONORS}?bloodGroup=AB-&district=Khulna`);
check('blocked donor is excluded',
  !(blocked.json.data.donors || []).some((d) => d.name === khulnaName));
await db.collection('user').updateOne(
  { _id: new mongoose.Types.ObjectId(khulnaDonor.id) },
  { $set: { status: 'active' } }
);
const restored = await api(`${DONORS}?bloodGroup=AB-&district=Khulna`);
check('restored donor is listed again',
  (restored.json.data.donors || []).some((d) => d.name === khulnaName));

// ── GET /api/v1/stats/home ───────────────────────────────────────────────────
console.log('\n── Home stats: public counters ──');
const home = await api(HOME);
check('no token → 200 (public)', home.status === 200, `got ${home.status}`);
const homeData = home.json?.data || {};
check('totalDonors is an integer ≥ 1', Number.isInteger(homeData.totalDonors) && homeData.totalDonors >= 1,
  `got ${homeData.totalDonors}`);
check('totalDonationRequests is an integer ≥ 1',
  Number.isInteger(homeData.totalDonationRequests) && homeData.totalDonationRequests >= 2,
  `got ${homeData.totalDonationRequests}`);
check('pendingRequests is an integer ≥ 0 and ≤ total',
  Number.isInteger(homeData.pendingRequests) && homeData.pendingRequests >= 0 &&
  homeData.pendingRequests <= homeData.totalDonationRequests,
  `pending=${homeData.pendingRequests} total=${homeData.totalDonationRequests}`);
check('pendingRequests includes our 2 open requests', homeData.pendingRequests >= 2,
  `got ${homeData.pendingRequests}`);
// The dev database may already hold REAL verified payments, so the public
// counter must equal the actual verified sum rather than a hard 0.
const homeVerifiedSum =
  (
    await db
      .collection('funding')
      .aggregate([{ $match: { status: 'verified' } }, { $group: { _id: null, sum: { $sum: '$amount' } } }])
      .toArray()
  )[0]?.sum || 0;
check('totalFunding equals the verified funding sum', homeData.totalFunding === homeVerifiedSum,
  `got ${homeData.totalFunding}, verified sum ${homeVerifiedSum}`);

const donorHome = await api(HOME, { token: requester.token });
check('signed-in donor gets the same 200', donorHome.status === 200, `got ${donorHome.status}`);

// ── Summary ──────────────────────────────────────────────────────────────────
const failed = results.filter((r) => !r.ok);
console.log('\n============================================================');
console.log(`TOTAL: ${results.length}  PASS: ${results.length - failed.length}  FAIL: ${failed.length}`);
if (failed.length) {
  console.log('Failed:');
  for (const f of failed) console.log(`  ✗ ${f.name}${f.detail ? ` — ${f.detail}` : ''}`);
}
await purgeFixtures(); // leave the shared DB as we found it
await mongoose.disconnect();
process.exit(failed.length ? 1 : 0);
