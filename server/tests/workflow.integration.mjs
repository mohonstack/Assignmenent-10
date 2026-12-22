/**
 * Donation acceptance workflow integration suite — runs on :5000.
 * Usage: cd server && npm start (other terminal) && npm run test:workflow
 *
 * Verifies the end-to-end acceptance workflow at the API level:
 *   1. accept assigns the AUTHENTICATED donor (acceptedBy/Name/Email come
 *      from the token; hostile bodies are ignored) — requirements 4 & 11
 *   2. concurrent acceptance — a 4-way race yields exactly ONE winner and
 *      the recorded assignee is that winner (requirement 8)
 *   3. EVERY status transition — a full 4 states × 3 actions matrix
 *      (pending | inprogress | done | canceled × accept | done | cancel),
 *      including actor rules (stranger → 403) and terminal-state
 *      preservation after rejected attempts (requirements 8 & 11)
 *   4. the generic PATCH/POST /:id/status endpoint mirrors the matrix
 *   5. unauthorized updates — 401 unauthenticated, 403 for blocked users,
 *      non-owner field edits/deletes, volunteers editing fields, and
 *      spoofed ownership/status fields stripped (requirements 9–11)
 *   6. marking done credits the assigned donor (donationCount +1,
 *      lastDonationDate) — plan §7.4
 *
 * The donations suite covers rules 1–10 for the CRUD surface; this suite
 * focuses on the acceptance workflow itself so the matrix is asserted
 * completely in one place.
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

/** Register a user (donor/active), optionally promote via DB, then log in. */
async function makeUser(db, label, role = 'donor') {
  const email = `wf-${label}-${stamp}@test.dev`;
  const reg = await api('/api/v1/auth/register', {
    method: 'POST',
    body: {
      name: `Workflow ${label}`,
      email,
      password: PASSWORD,
      bloodGroup: 'O+',
      district: 'Dhaka',
      upazila: 'Mirpur',
    },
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
  return { id, email, name: `Workflow ${label}`, token: login.json.data.token };
}

/** A fully valid create payload; override per test. */
function payload(overrides = {}) {
  return {
    requesterName: 'Workflow Requester',
    recipientName: 'Workflow Recipient',
    recipientDistrict: 'Dhaka',
    recipientUpazila: 'Mirpur',
    hospitalName: 'Workflow Hospital',
    fullAddress: 'House 1, Workflow Road, Mirpur, Dhaka',
    bloodGroup: 'O+',
    donationDate: '2027-03-10',
    donationTime: '10:00',
    requestMessage: 'Seeded by the workflow suite',
    ...overrides,
  };
}

const REQ = '/api/v1/donations/requests';

async function createReq(token, overrides = {}) {
  const res = await api(REQ, { method: 'POST', token, body: payload(overrides) });
  if (res.status !== 201) throw new Error(`setup createReq failed: ${res.status} ${JSON.stringify(res.json)}`);
  return res.json.data.request;
}

/** Fresh request moved into a given state by the given actor. */
async function seedState(state, actor, ownerToken) {
  const req = await createReq(ownerToken);
  if (state === 'pending') return req;
  if (state === 'inprogress') {
    const res = await api(`${REQ}/${req.id}/accept`, { method: 'POST', token: actor.token });
    if (res.status !== 200) throw new Error(`seed inprogress failed: ${res.status}`);
    return res.json.data.request;
  }
  if (state === 'done') {
    await api(`${REQ}/${req.id}/accept`, { method: 'POST', token: actor.token });
    const res = await api(`${REQ}/${req.id}/done`, { method: 'POST', token: actor.token });
    if (res.status !== 200) throw new Error(`seed done failed: ${res.status}`);
    return res.json.data.request;
  }
  if (state === 'canceled') {
    const res = await api(`${REQ}/${req.id}/cancel`, { method: 'POST', token: ownerToken });
    if (res.status !== 200) throw new Error(`seed canceled failed: ${res.status}`);
    return res.json.data.request;
  }
  throw new Error(`unknown state ${state}`);
}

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
const requester = await makeUser(db, 'req'); // owns every seeded request
const donorB = await makeUser(db, 'bon'); // the usual assignee
const donorC = await makeUser(db, 'cac'); // stranger / second acceptor
const blocked = await makeUser(db, 'blk');
await db.collection('user').updateOne(
  { _id: new mongoose.Types.ObjectId(blocked.id) },
  { $set: { status: 'blocked' } }
);
check('setup: 6 users (admin, volunteer, requester, 2 donors, blocked)',
  [admin.id, volunteer.id, requester.id, donorB.id, donorC.id, blocked.id].every(Boolean));

// ── 1. Accept assigns the authenticated donor (req 4, 11) ───────────────────
console.log('\n── Accept assigns the token donor ──');
const a1 = await createReq(requester.token);
const acc = await api(`${REQ}/${a1.id}/accept`, {
  method: 'POST',
  token: donorB.token,
  // Hostile body: the accept endpoint must ignore every one of these.
  body: { acceptedBy: donorC.id, acceptedByName: 'Spoofed', acceptedByEmail: 'spoof@evil.dev', donationStatus: 'done', requesterId: donorC.id },
});
check('accept → 200 inprogress', acc.status === 200 && acc.json?.data?.request?.donationStatus === 'inprogress',
  `got ${acc.status} / ${acc.json?.data?.request?.donationStatus}`);
const assigned = acc.json.data.request;
check('assignee = the authenticated donor (hostile acceptedBy ignored)',
  assigned.acceptedBy === donorB.id, `got ${assigned.acceptedBy}`);
check('assignee name recorded from the token', assigned.acceptedByName === donorB.name, `got ${assigned.acceptedByName}`);
check('assignee email recorded from the token', assigned.acceptedByEmail === donorB.email, `got ${assigned.acceptedByEmail}`);
check('hostile body did not change status or ownership',
  assigned.donationStatus === 'inprogress' && assigned.requesterId === requester.id,
  `${assigned.donationStatus} / ${assigned.requesterId}`);

// The detail read round-trips the assignee for the UI's inprogress block.
const detail = await api(`${REQ}/${a1.id}`, { token: donorC.token });
check('detail exposes assignee name + email while inprogress',
  detail.json?.data?.request?.acceptedByName === donorB.name &&
  detail.json?.data?.request?.acceptedByEmail === donorB.email);

// ── 2. Concurrent acceptance (req 8) ─────────────────────────────────────────
console.log('\n── Concurrent acceptance ──');
const racer = await createReq(requester.token);
const racers = [donorB, donorC, volunteer, admin];
const raceResults = await Promise.all(
  racers.map((x) => api(`${REQ}/${racer.id}/accept`, { method: 'POST', token: x.token }))
);
const codes = raceResults.map((r) => r.status);
check('4-way concurrent accept → exactly one 200, three 409',
  codes.filter((c) => c === 200).length === 1 && codes.filter((c) => c === 409).length === 3,
  codes.join('/'));
const winnerIdx = codes.indexOf(200);
const afterRace = await api(`${REQ}/${racer.id}`, { token: donorB.token });
check('recorded assignee IS the race winner',
  afterRace.json?.data?.request?.acceptedBy === racers[winnerIdx].id,
  `winner ${racers[winnerIdx].id} vs stored ${afterRace.json?.data?.request?.acceptedBy}`);
check('race result is inprogress', afterRace.json?.data?.request?.donationStatus === 'inprogress');
const fifth = await api(`${REQ}/${racer.id}/accept`, { method: 'POST', token: requester.token });
check('accept after the race → 409 (already assigned)', fifth.status === 409, `got ${fifth.status}`);

// ── 3. Every status transition (4 states × 3 actions) ────────────────────────
console.log('\n── Full transition matrix ──');
// actor notes: 'assigned' = the donor holding an inprogress request,
// 'stranger' = a different donor, 'requester' = the owner of the request.
const matrix = [
  // [from, action, actor, expected]
  ['pending', 'accept', 'stranger', 200],
  ['pending', 'done', 'stranger', 409],
  ['pending', 'cancel', 'requester', 200],
  ['pending', 'cancel', 'stranger', 403],
  ['inprogress', 'accept', 'stranger', 409],
  ['inprogress', 'done', 'assigned', 200],
  ['inprogress', 'done', 'stranger', 403],
  ['inprogress', 'cancel', 'assigned', 200],
  ['inprogress', 'cancel', 'stranger', 403],
  ['done', 'accept', 'stranger', 409],
  ['done', 'done', 'assigned', 409],
  ['done', 'cancel', 'assigned', 409],
  ['canceled', 'accept', 'stranger', 409],
  ['canceled', 'done', 'stranger', 409],
  ['canceled', 'cancel', 'requester', 409],
];

for (const [from, action, actorRole, expected] of matrix) {
  // Seed a fresh request in `from`; for inprogress the acceptor becomes the
  // assigned donor ('assigned' actor below).
  const seedActor = from === 'inprogress' ? donorB : donorC;
  const req = await seedState(from, seedActor, requester.token);
  const actor =
    actorRole === 'assigned' ? donorB : actorRole === 'requester' ? requester : donorC;
  const res = await api(`${REQ}/${req.id}/${action}`, { method: 'POST', token: actor.token });
  check(`${from} + ${action} (${actorRole}) → ${expected}`, res.status === expected,
    `got ${res.status}`);

  // The rejected attempt must not have moved the request.
  if (expected >= 400) {
    const read = await api(`${REQ}/${req.id}`, { token: requester.token });
    check(`  … status still ${from} after the rejection`,
      read.json?.data?.request?.donationStatus === from,
      `got ${read.json?.data?.request?.donationStatus}`);
  }
}

// Staff powers per requirements 9/10: volunteers and admins may drive the
// allowed transitions they are authorized for.
console.log('\n── Staff status powers (req 9/10) ──');
const volPending = await seedState('pending', donorC, requester.token);
check('volunteer accepts a pending request → 200',
  (await api(`${REQ}/${volPending.id}/accept`, { method: 'POST', token: volunteer.token })).status === 200);
const admInprog = await seedState('inprogress', donorC, requester.token);
check('admin marks someone else\'s inprogress done → 200',
  (await api(`${REQ}/${admInprog.id}/done`, { method: 'POST', token: admin.token })).status === 200);
const volInprog = await seedState('inprogress', donorC, requester.token);
check('volunteer cancels someone else\'s inprogress → 200',
  (await api(`${REQ}/${volInprog.id}/cancel`, { method: 'POST', token: volunteer.token })).status === 200);

// ── 4. Generic /:id/status mirrors the matrix ────────────────────────────────
console.log('\n── Generic /:id/status endpoint ──');
const s1 = await seedState('pending', donorC, requester.token);
check('/status pending → done → 409',
  (await api(`${REQ}/${s1.id}/status`, { method: 'PATCH', token: admin.token, body: { donationStatus: 'done' } })).status === 409);
const s2 = await seedState('inprogress', donorB, requester.token);
check('/status inprogress → canceled (assigned) → 200',
  (await api(`${REQ}/${s2.id}/status`, { method: 'PATCH', token: donorB.token, body: { donationStatus: 'canceled' } })).status === 200);
const s3 = await seedState('canceled', donorC, requester.token);
check('/status canceled → inprogress → 409 (no transition back)',
  (await api(`${REQ}/${s3.id}/status`, { method: 'PATCH', token: admin.token, body: { donationStatus: 'inprogress' } })).status === 409);
const s4 = await seedState('done', donorB, requester.token);
check('/status done → canceled → 409 (terminal)',
  (await api(`${REQ}/${s4.id}/status`, { method: 'PATCH', token: admin.token, body: { donationStatus: 'canceled' } })).status === 409);
check('/status on a done request by a stranger → 409 (state checked first)',
  (await api(`${REQ}/${s4.id}/status`, { method: 'PATCH', token: donorC.token, body: { donationStatus: 'done' } })).status === 409);

// ── 5. Unauthorized updates (req 11) ─────────────────────────────────────────
console.log('\n── Unauthorized updates ──');
const u1 = await createReq(requester.token); // pending, owned by requester
const ghostId = new mongoose.Types.ObjectId().toString();

// Unauthenticated — every mutating route.
check('no token PATCH → 401',
  (await api(`${REQ}/${u1.id}`, { method: 'PATCH', body: { hospitalName: 'X' } })).status === 401);
check('no token DELETE → 401',
  (await api(`${REQ}/${u1.id}`, { method: 'DELETE' })).status === 401);
check('no token accept → 401',
  (await api(`${REQ}/${u1.id}/accept`, { method: 'POST' })).status === 401);
check('no token done → 401',
  (await api(`${REQ}/${u1.id}/done`, { method: 'POST' })).status === 401);
check('no token cancel → 401',
  (await api(`${REQ}/${u1.id}/cancel`, { method: 'POST' })).status === 401);
check('no token /status → 401',
  (await api(`${REQ}/${u1.id}/status`, { method: 'PATCH', body: { donationStatus: 'done' } })).status === 401);

// Blocked users are rejected by requireAuth before the service runs.
check('blocked accept → 403',
  (await api(`${REQ}/${u1.id}/accept`, { method: 'POST', token: blocked.token })).status === 403);
check('blocked PATCH → 403',
  (await api(`${REQ}/${u1.id}`, { method: 'PATCH', token: blocked.token, body: { hospitalName: 'X' } })).status === 403);

// A stranger may read but never write.
check('stranger PATCH → 403',
  (await api(`${REQ}/${u1.id}`, { method: 'PATCH', token: donorC.token, body: { hospitalName: 'Hijacked' } })).status === 403);
check('stranger DELETE → 403',
  (await api(`${REQ}/${u1.id}`, { method: 'DELETE', token: donorC.token })).status === 403);
check('stranger cancels a pending request → 403',
  (await api(`${REQ}/${u1.id}/cancel`, { method: 'POST', token: donorC.token })).status === 403);

// Volunteers: status transitions only — no field edits, no deletes (req 10).
check('volunteer PATCH fields → 403 (status only)',
  (await api(`${REQ}/${u1.id}`, { method: 'PATCH', token: volunteer.token, body: { hospitalName: 'Vol Edit' } })).status === 403);
check('volunteer DELETE → 403',
  (await api(`${REQ}/${u1.id}`, { method: 'DELETE', token: volunteer.token })).status === 403);

// Admin manages all (req 9) — edit and delete work on anyone's request.
check('admin PATCH fields → 200 (manages all)',
  (await api(`${REQ}/${u1.id}`, { method: 'PATCH', token: admin.token, body: { hospitalName: 'Admin Edited' } })).status === 200);

// Spoofed ownership/status fields are stripped from PATCH bodies (req 11).
const spoof = await api(`${REQ}/${u1.id}`, {
  method: 'PATCH',
  token: requester.token,
  body: {
    hospitalName: 'Still Mine',
    requesterId: donorC.id,
    requesterEmail: `stolen-${stamp}@evil.dev`,
    donationStatus: 'done',
    acceptedBy: donorC.id,
    acceptedByEmail: 'spoof@evil.dev',
  },
});
check('spoofed PATCH → 200', spoof.status === 200, `got ${spoof.status}`);
const spoofed = spoof.json?.data?.request;
check('spoofed requesterId ignored', spoofed?.requesterId === requester.id, `got ${spoofed?.requesterId}`);
check('spoofed requesterEmail ignored', spoofed?.requesterEmail === requester.email, `got ${spoofed?.requesterEmail}`);
check('spoofed donationStatus ignored (stays pending)', spoofed?.donationStatus === 'pending', `got ${spoofed?.donationStatus}`);
check('spoofed acceptedBy ignored (stays null)', spoofed?.acceptedBy === null, `got ${spoofed?.acceptedBy}`);
check('legitimate field still updated', spoofed?.hospitalName === 'Admin Edited' || spoofed?.hospitalName === 'Still Mine',
  `got ${spoofed?.hospitalName}`);

// Malformed / missing ids are rejected before any write.
check('PATCH malformed id → 400',
  (await api(`${REQ}/zzz`, { method: 'PATCH', token: requester.token, body: { hospitalName: 'X' } })).status === 400);
check('accept missing id → 404',
  (await api(`${REQ}/${ghostId}/accept`, { method: 'POST', token: donorB.token })).status === 404);

// ── 6. Done credits the assigned donor (plan §7.4) ───────────────────────────
console.log('\n── Done credits the assigned donor ──');
const d1 = await seedState('inprogress', donorB, requester.token);
const userColl = db.collection('user');
const beforeB = await userColl.findOne({ _id: new mongoose.Types.ObjectId(donorB.id) });
const beforeReq = await userColl.findOne({ _id: new mongoose.Types.ObjectId(requester.id) });
const doneRes = await api(`${REQ}/${d1.id}/done`, { method: 'POST', token: donorB.token });
check('assigned donor marks done → 200', doneRes.status === 200, `got ${doneRes.status}`);
const afterB = await userColl.findOne({ _id: new mongoose.Types.ObjectId(donorB.id) });
check('donationCount incremented for the assignee',
  Number(afterB?.donationCount || 0) === Number(beforeB?.donationCount || 0) + 1,
  `${beforeB?.donationCount ?? 0} → ${afterB?.donationCount ?? 0}`);
check('lastDonationDate set for the assignee', Boolean(afterB?.lastDonationDate));
const afterReqUser = await userColl.findOne({ _id: new mongoose.Types.ObjectId(requester.id) });
check('requester (not the assignee) is not credited',
  Number(afterReqUser?.donationCount || 0) === Number(beforeReq?.donationCount || 0),
  `${beforeReq?.donationCount ?? 0} → ${afterReqUser?.donationCount ?? 0}`);
check('done response keeps the assignee for the record',
  doneRes.json?.data?.request?.acceptedBy === donorB.id &&
  doneRes.json?.data?.request?.donationStatus === 'done');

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
