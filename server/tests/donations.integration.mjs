/**
 * Donation request integration test suite — runs against the live server on :5000.
 * Usage: cd server && npm start   (other terminal) && npm run test:donations
 *
 * Covers the assignment rules:
 *   1  default status pending
 *   2  only active users create (blocked → 403)
 *   3  donors manage only their own requests
 *   4  admin manages all requests
 *   5  volunteers view all + update donation status only
 *   6  a donor accepts pending → inprogress
 *   7  only the assigned donor marks inprogress done/canceled
 *   8  atomic accept — concurrent double-accept yields exactly one winner
 *   9  server-side validation of all fields
 *   10 ownership never taken from the client
 * plus: pagination + status filtering, the /donation-requests alias mount,
 *       and the generic /:id/status endpoint (aliases normalised).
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
  const email = `${label}-${stamp}@test.dev`;
  const reg = await api('/api/v1/auth/register', {
    method: 'POST',
    body: { name: `User ${label}`, email, password: PASSWORD, bloodGroup: 'O+', district: 'Dhaka', upazila: 'Mirpur' },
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

/** A fully valid create payload; override per test. */
function payload(overrides = {}) {
  return {
    requesterName: 'Owner Donor',
    recipientName: 'Rahim Uddin',
    recipientDistrict: 'Dhaka',
    recipientUpazila: 'Mirpur',
    hospitalName: 'City Hospital',
    fullAddress: 'House 12, Road 5, Mirpur, Dhaka',
    bloodGroup: 'O+',
    donationDate: '2027-01-15',
    donationTime: '09:30',
    requestMessage: 'Urgent need for surgery',
    ...overrides,
  };
}

const REQ = '/api/v1/donations/requests';

async function createReq(token, overrides = {}) {
  const res = await api(REQ, { method: 'POST', token, body: payload(overrides) });
  if (res.status !== 201) throw new Error(`setup createReq failed: ${res.status} ${JSON.stringify(res.json)}`);
  return res.json.data.request;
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
const admin = await makeUser(db, 'dadm', 'admin');
const volunteer = await makeUser(db, 'dvol', 'volunteer');
const owner = await makeUser(db, 'down');
const donorB = await makeUser(db, 'dbon');
const donorC = await makeUser(db, 'dcac');
const blocked = await makeUser(db, 'dblk');
await db.collection('user').updateOne(
  { _id: new mongoose.Types.ObjectId(blocked.id) },
  { $set: { status: 'blocked' } }
);
check('setup: 6 users created (admin, volunteer, 3 donors, blocked)',
  [admin.id, volunteer.id, owner.id, donorB.id, donorC.id, blocked.id].every(Boolean));

// ── 1/9/10. Create ───────────────────────────────────────────────────────────
console.log('\n── Create (rules 1, 2, 9, 10) ──');
const created = await api(REQ, { method: 'POST', token: owner.token, body: payload() });
check('create → 201', created.status === 201, `got ${created.status}`);
const first = created.json?.data?.request;
check('envelope: data.request.id present', Boolean(first?.id));
check('rule 1: default donationStatus pending', first?.donationStatus === 'pending', `got ${first?.donationStatus}`);
check('rule 10: requesterId from token, not body', first?.requesterId === owner.id, `got ${first?.requesterId}`);
check('rule 10: requesterEmail from token', first?.requesterEmail === owner.email, `got ${first?.requesterEmail}`);
check('stored fields round-trip', first?.hospitalName === 'City Hospital' && first?.bloodGroup === 'O+'
  && first?.donationDate === '2027-01-15' && first?.donationTime === '09:30');
check('createdAt/updatedAt present', Boolean(first?.createdAt && first?.updatedAt));

const hostile = await api(REQ, {
  method: 'POST', token: owner.token,
  body: payload({
    requesterId: donorB.id,
    requesterEmail: `victim-${stamp}@evil.dev`,
    donationStatus: 'done',
    acceptedBy: donorB.id,
    acceptedByName: 'Spoof',
    requesterName: 'Spoofed Name',
  }),
});
check('hostile create → 201', hostile.status === 201, `got ${hostile.status}`);
const hReq = hostile.json?.data?.request;
check('rule 10: hostile requesterId stripped', hReq?.requesterId === owner.id, `got ${hReq?.requesterId}`);
check('rule 10: hostile requesterEmail stripped', hReq?.requesterEmail === owner.email, `got ${hReq?.requesterEmail}`);
check('rule 1: donationStatus forced pending', hReq?.donationStatus === 'pending', `got ${hReq?.donationStatus}`);
check('rule 10: acceptedBy stripped', hReq?.acceptedBy === null, `got ${hReq?.acceptedBy}`);
check('requesterName accepted (display field, defaulted)', hReq?.requesterName === 'Spoofed Name');

// Rule 9 — required fields and formats each rejected server-side.
const invalidCases = [
  ['missing requesterName → 400', payload({ requesterName: undefined })],
  ['missing recipientName → 400', payload({ recipientName: undefined })],
  ['missing recipientDistrict → 400', payload({ recipientDistrict: undefined })],
  ['missing recipientUpazila → 400', payload({ recipientUpazila: undefined })],
  ['missing hospitalName → 400', payload({ hospitalName: undefined })],
  ['missing fullAddress → 400', payload({ fullAddress: undefined })],
  ['missing bloodGroup → 400', payload({ bloodGroup: undefined })],
  ['missing donationDate → 400', payload({ donationDate: undefined })],
  ['missing donationTime → 400', payload({ donationTime: undefined })],
  ['invalid bloodGroup → 400', payload({ bloodGroup: 'Z+' })],
  ['malformed requesterEmail → 400', payload({ requesterEmail: 'not-an-email' })],
  ['impossible date shape → 400', payload({ donationDate: '2026-13-45' })],
  ['non-calendar date (2026-02-30) → 400', payload({ donationDate: '2026-02-30' })],
  ['invalid time (25:00) → 400', payload({ donationTime: '25:00' })],
  ['hospitalName over 120 chars → 400', payload({ hospitalName: 'H'.repeat(121) })],
  ['fullAddress under 5 chars → 400', payload({ fullAddress: 'abc' })],
  ['requestMessage over 500 chars → 400', payload({ requestMessage: 'x'.repeat(501) })],
  ['empty body → 400', {}],
];
for (const [name, body] of invalidCases) {
  const res = await api(REQ, { method: 'POST', token: owner.token, body });
  check(name, res.status === 400, `got ${res.status}`);
}

const noToken = await api(REQ, { method: 'POST', body: payload() });
check('create without token → 401', noToken.status === 401, `got ${noToken.status}`);
const blockedCreate = await api(REQ, { method: 'POST', token: blocked.token, body: payload() });
check('rule 2: blocked user create → 403', blockedCreate.status === 403, `got ${blockedCreate.status}`);
const volCreate = await api(REQ, { method: 'POST', token: volunteer.token, body: payload({ recipientName: 'Volunteer Case' }) });
check('rule 2: any active user (volunteer) can create → 201', volCreate.status === 201, `got ${volCreate.status}`);

// ── Get single ───────────────────────────────────────────────────────────────
console.log('\n── Get single (GET /requests/:id) ──');
const mine1 = await api(`${REQ}/${first.id}`, { token: owner.token });
check('owner detail → 200', mine1.status === 200, `got ${mine1.status}`);
check('detail returns same id', mine1.json?.data?.request?.id === first.id);
const stranger = await api(`${REQ}/${first.id}`, { token: donorB.token });
check('other authenticated user may view → 200', stranger.status === 200, `got ${stranger.status}`);
check('detail without token → 401', (await api(`${REQ}/${first.id}`)).status === 401);
const malformed = await api(`${REQ}/abc`, { token: owner.token });
check('malformed id → 400', malformed.status === 400, `got ${malformed.status}`);
const ghostId = new mongoose.Types.ObjectId().toString();
const missing = await api(`${REQ}/${ghostId}`, { token: owner.token });
check('valid-but-missing id → 404', missing.status === 404, `got ${missing.status}`);
check('blocked user detail → 403', (await api(`${REQ}/${first.id}`, { token: blocked.token })).status === 403);

// ── List all (staff only — rule 5) ───────────────────────────────────────────
console.log('\n── List all (GET /requests — volunteer, admin) ──');
// Seed known statuses for the filter assertions.
const seedPending = await createReq(owner.token, { bloodGroup: 'A+', recipientName: 'Kuddus Miah Searchable' });
const seedInprog = await createReq(owner.token);
await api(`${REQ}/${seedInprog.id}/accept`, { method: 'POST', token: donorB.token });
const seedCanceled = await createReq(owner.token);
await api(`${REQ}/${seedCanceled.id}/cancel`, { method: 'POST', token: owner.token });
const seedDone = await createReq(owner.token);
await api(`${REQ}/${seedDone.id}/accept`, { method: 'POST', token: donorC.token });
await api(`${REQ}/${seedDone.id}/done`, { method: 'POST', token: donorC.token });

const adminList = await api(REQ, { token: admin.token });
check('admin list → 200 with data.requests + meta', adminList.status === 200
  && Array.isArray(adminList.json?.data?.requests) && Number.isFinite(adminList.json?.meta?.total),
  `got ${adminList.status}`);
check('rule 4/5: volunteer list → 200', (await api(REQ, { token: volunteer.token })).status === 200);
check('rule 5: donor (non-staff) list → 403', (await api(REQ, { token: owner.token })).status === 403);
check('list without token → 401', (await api(REQ)).status === 401);
check('blocked user list → 403', (await api(REQ, { token: blocked.token })).status === 403);

const pendingList = await api(`${REQ}?donationStatus=pending`, { token: admin.token });
check('filter donationStatus=pending → only pending', pendingList.status === 200
  && pendingList.json.data.requests.length >= 1
  && pendingList.json.data.requests.every((r) => r.donationStatus === 'pending'));
const aliasList = await api(`${REQ}?status=canceled`, { token: admin.token });
check('alias param ?status=canceled normalised', aliasList.status === 200
  && aliasList.json.data.requests.length >= 1
  && aliasList.json.data.requests.every((r) => r.donationStatus === 'canceled'),
  `got ${aliasList.status}`);
const badStatus = await api(`${REQ}?donationStatus=bogus`, { token: admin.token });
check('invalid status filter → 400', badStatus.status === 400, `got ${badStatus.status}`);
const paged = await api(`${REQ}?limit=2`, { token: admin.token });
check('limit=2 → 2 rows, meta.limit=2', paged.json?.data?.requests?.length === 2 && paged.json?.meta?.limit === 2);
check('meta.totalPages computed', paged.json?.meta?.totalPages >= 1 && paged.json?.meta?.total >= 2);
const farPage = await api(`${REQ}?page=999`, { token: admin.token });
check('page beyond end → 200, empty rows, real total', farPage.status === 200
  && farPage.json.data.requests.length === 0 && farPage.json.meta.total >= 1);
const groupList = await api(`${REQ}?bloodGroup=A%2B`, { token: admin.token });
check('bloodGroup filter → only A+', groupList.status === 200
  && groupList.json.data.requests.every((r) => r.bloodGroup === 'A+'));
const searchList = await api(`${REQ}?search=Kuddus`, { token: admin.token });
check('search finds recipient by name', searchList.status === 200
  && searchList.json.data.requests.some((r) => r.id === seedPending.id));

// ── Get own (rule 3 scope) ───────────────────────────────────────────────────
console.log('\n── Own requests (GET /requests/mine) ──');
const donorBOwn = await createReq(donorB.token, { recipientName: 'For Donor B' });
const volOwn = await createReq(volunteer.token, { recipientName: 'For Volunteer' });
const ownerMine = await api(`${REQ}/mine`, { token: owner.token });
check('mine → 200 with rows + meta', ownerMine.status === 200
  && Array.isArray(ownerMine.json?.data?.requests) && Number.isFinite(ownerMine.json?.meta?.total));
check('rule 3: mine contains ONLY own requests', ownerMine.json.data.requests.length >= 1
  && ownerMine.json.data.requests.every((r) => r.requesterId === owner.id));
const bMine = await api(`${REQ}/mine`, { token: donorB.token });
check("mine excludes other users' requests", bMine.json.data.requests.length >= 1
  && bMine.json.data.requests.every((r) => r.requesterId === donorB.id)
  && bMine.json.data.requests.some((r) => r.id === donorBOwn.id)
  && !bMine.json.data.requests.some((r) => r.id === first.id));
const volMine = await api(`${REQ}/mine`, { token: volunteer.token });
check('rule 5: volunteer mine = own only, not all', volMine.status === 200
  && volMine.json.data.requests.every((r) => r.requesterId === volunteer.id)
  && volMine.json.data.requests.some((r) => r.id === volOwn.id));
check('mine without token → 401', (await api(`${REQ}/mine`)).status === 401);
check('blocked user mine → 403', (await api(`${REQ}/mine`, { token: blocked.token })).status === 403);
const minePending = await api(`${REQ}/mine?donationStatus=pending`, { token: owner.token });
check('status filter works on mine', minePending.status === 200
  && minePending.json.data.requests.every((r) => r.donationStatus === 'pending'));
const minePage = await api(`${REQ}/mine?limit=1`, { token: owner.token });
check('pagination works on mine (limit=1)', minePage.json?.data?.requests?.length === 1
  && minePage.json?.meta?.limit === 1 && minePage.json?.meta?.totalPages >= 2);

// ── Update (rules 3, 4, 5, 10) ──────────────────────────────────────────────
console.log('\n── Update (PATCH /requests/:id) ──');
const target = await createReq(owner.token, { hospitalName: 'Old Hospital' });
const ownerUpd = await api(`${REQ}/${target.id}`, {
  method: 'PATCH', token: owner.token,
  body: { hospitalName: 'New Hospital', fullAddress: 'House 99, Gulshan, Dhaka' },
});
check('rule 3: owner edits own → 200', ownerUpd.status === 200, `got ${ownerUpd.status}`);
check('update response carries new values', ownerUpd.json?.data?.request?.hospitalName === 'New Hospital');
const reRead = await api(`${REQ}/${target.id}`, { token: owner.token });
check('update persisted (re-read)', reRead.json?.data?.request?.hospitalName === 'New Hospital'
  && reRead.json?.data?.request?.fullAddress === 'House 99, Gulshan, Dhaka');

const adminUpd = await api(`${REQ}/${target.id}`, {
  method: 'PATCH', token: admin.token, body: { hospitalName: 'Admin Edited' },
});
check('rule 4: admin edits any → 200', adminUpd.status === 200, `got ${adminUpd.status}`);

const strangerUpd = await api(`${REQ}/${target.id}`, {
  method: 'PATCH', token: donorB.token, body: { hospitalName: 'Hijacked' },
});
check('rule 3: other donor edits → 403', strangerUpd.status === 403, `got ${strangerUpd.status}`);
const volUpd = await api(`${REQ}/${target.id}`, {
  method: 'PATCH', token: volunteer.token, body: { hospitalName: 'Vol Edit' },
});
check('rule 5: volunteer edits fields → 403 (status only)', volUpd.status === 403, `got ${volUpd.status}`);
check('update without token → 401',
  (await api(`${REQ}/${target.id}`, { method: 'PATCH', body: { hospitalName: 'x' } })).status === 401);
check('blocked user update → 403',
  (await api(`${REQ}/${target.id}`, { method: 'PATCH', token: blocked.token, body: { hospitalName: 'x' } })).status === 403);

const hostileUpd = await api(`${REQ}/${target.id}`, {
  method: 'PATCH', token: owner.token,
  body: { requesterId: donorC.id, requesterEmail: `steal-${stamp}@x.dev`, donationStatus: 'done', acceptedBy: donorC.id, bloodGroup: 'B+' },
});
check('rule 10: hostile PATCH → 200', hostileUpd.status === 200, `got ${hostileUpd.status}`);
const hUpd = hostileUpd.json?.data?.request;
check('rule 10: requesterId unchanged', hUpd?.requesterId === owner.id, `got ${hUpd?.requesterId}`);
check('rule 10: requesterEmail unchanged', hUpd?.requesterEmail === owner.email, `got ${hUpd?.requesterEmail}`);
check('rule 10: donationStatus unchanged by PATCH', hUpd?.donationStatus === 'pending', `got ${hUpd?.donationStatus}`);
check('rule 10: acceptedBy unchanged', hUpd?.acceptedBy === null, `got ${hUpd?.acceptedBy}`);
check('legit field in same payload still applied', hUpd?.bloodGroup === 'B+', `got ${hUpd?.bloodGroup}`);

check('PATCH invalid bloodGroup → 400',
  (await api(`${REQ}/${target.id}`, { method: 'PATCH', token: owner.token, body: { bloodGroup: 'Q-' } })).status === 400);
check('PATCH invalid date → 400',
  (await api(`${REQ}/${target.id}`, { method: 'PATCH', token: owner.token, body: { donationDate: 'not-a-date' } })).status === 400);
const noopUpd = await api(`${REQ}/${target.id}`, { method: 'PATCH', token: owner.token, body: {} });
check('PATCH empty payload → 200 no-op', noopUpd.status === 200 && noopUpd.json?.data?.request?.hospitalName === 'Admin Edited',
  `got ${noopUpd.status}`);
check('PATCH malformed id → 400',
  (await api(`${REQ}/zzz`, { method: 'PATCH', token: owner.token, body: { hospitalName: 'Valid Hospital' } })).status === 400);
check('PATCH missing id → 404',
  (await api(`${REQ}/${ghostId}`, { method: 'PATCH', token: owner.token, body: { hospitalName: 'Valid Hospital' } })).status === 404);

// ── Delete (rules 3, 4, 5) ───────────────────────────────────────────────────
console.log('\n── Delete (DELETE /requests/:id) ──');
const delStranger = await api(`${REQ}/${target.id}`, { method: 'DELETE', token: donorC.token });
check('rule 3: other donor deletes → 403', delStranger.status === 403, `got ${delStranger.status}`);
const delVol = await api(`${REQ}/${target.id}`, { method: 'DELETE', token: volunteer.token });
check('rule 5: volunteer deletes → 403', delVol.status === 403, `got ${delVol.status}`);
check('delete without token → 401',
  (await api(`${REQ}/${target.id}`, { method: 'DELETE' })).status === 401);
check('blocked user delete → 403',
  (await api(`${REQ}/${target.id}`, { method: 'DELETE', token: blocked.token })).status === 403);
const adminDel = await api(`${REQ}/${target.id}`, { method: 'DELETE', token: admin.token });
check('rule 4: admin deletes any → 200', adminDel.status === 200, `got ${adminDel.status}`);
check('deleted request gone → 404', (await api(`${REQ}/${target.id}`, { token: owner.token })).status === 404);
const ownDel = await createReq(owner.token);
const ownerDel = await api(`${REQ}/${ownDel.id}`, { method: 'DELETE', token: owner.token });
check('rule 3: owner deletes own → 200', ownerDel.status === 200, `got ${ownerDel.status}`);
check('own delete persisted → 404', (await api(`${REQ}/${ownDel.id}`, { token: owner.token })).status === 404);
check('DELETE malformed id → 400',
  (await api(`${REQ}/nope`, { method: 'DELETE', token: owner.token })).status === 400);
check('DELETE missing id → 404',
  (await api(`${REQ}/${ghostId}`, { method: 'DELETE', token: owner.token })).status === 404);

// ── Accept (rules 6, 8) ──────────────────────────────────────────────────────
console.log('\n── Accept (POST /requests/:id/accept) ──');
const acc1 = await createReq(owner.token);
const accepted = await api(`${REQ}/${acc1.id}/accept`, { method: 'POST', token: donorB.token });
check('rule 6: donor accepts pending → 200', accepted.status === 200, `got ${accepted.status}`);
const accDoc = accepted.json?.data?.request;
check('rule 6: status becomes inprogress', accDoc?.donationStatus === 'inprogress', `got ${accDoc?.donationStatus}`);
check('assigned donor recorded (acceptedBy)', accDoc?.acceptedBy === donorB.id, `got ${accDoc?.acceptedBy}`);
check('assigned donor name recorded', accDoc?.acceptedByName === 'User dbon', `got ${accDoc?.acceptedByName}`);
check('accept persisted (re-read)', (await api(`${REQ}/${acc1.id}`, { token: owner.token })).json?.data?.request?.donationStatus === 'inprogress');

const second = await api(`${REQ}/${acc1.id}/accept`, { method: 'POST', token: donorC.token });
check('rule 8: second donor accepts → 409', second.status === 409, `got ${second.status}`);
check('no double assignment (acceptedBy still B)', (await api(`${REQ}/${acc1.id}`, { token: donorC.token })).json?.data?.request?.acceptedBy === donorB.id);

// Rule 8 — hard race: two accepts fired concurrently, exactly one wins.
const racer = await createReq(owner.token);
const [race1, race2] = await Promise.all([
  api(`${REQ}/${racer.id}/accept`, { method: 'POST', token: donorB.token }),
  api(`${REQ}/${racer.id}/accept`, { method: 'POST', token: donorC.token }),
]);
const raceStatuses = [race1.status, race2.status].sort();
check('rule 8: concurrent accepts → exactly one 200, one 409',
  raceStatuses[0] === 200 && raceStatuses[1] === 409, `got ${raceStatuses.join('/')}`);
const racerDoc = (await api(`${REQ}/${racer.id}`, { token: admin.token })).json?.data?.request;
check('rule 8: exactly one acceptedBy after race', racerDoc?.donationStatus === 'inprogress'
  && [donorB.id, donorC.id].includes(racerDoc?.acceptedBy), `got ${racerDoc?.acceptedBy}`);

const doneForAccept = await createReq(owner.token);
await api(`${REQ}/${doneForAccept.id}/accept`, { method: 'POST', token: donorC.token });
await api(`${REQ}/${doneForAccept.id}/done`, { method: 'POST', token: donorC.token });
check('accept a done request → 409',
  (await api(`${REQ}/${doneForAccept.id}/accept`, { method: 'POST', token: donorB.token })).status === 409);
check('accept without token → 401',
  (await api(`${REQ}/${acc1.id}/accept`, { method: 'POST' })).status === 401);
check('rule 2: blocked user accept → 403',
  (await api(`${REQ}/${racer.id}/accept`, { method: 'POST', token: blocked.token })).status === 403);
const adminAccept = await createReq(owner.token);
check('rule 4: admin can accept pending → 200',
  (await api(`${REQ}/${adminAccept.id}/accept`, { method: 'POST', token: admin.token })).status === 200);
const volAccept = await createReq(owner.token);
check('rule 5: volunteer can accept pending → 200',
  (await api(`${REQ}/${volAccept.id}/accept`, { method: 'POST', token: volunteer.token })).status === 200);
check('accept malformed id → 400',
  (await api(`${REQ}/abc/accept`, { method: 'POST', token: donorB.token })).status === 400);
check('accept missing id → 404',
  (await api(`${REQ}/${ghostId}/accept`, { method: 'POST', token: donorB.token })).status === 404);

// ── Done (rule 7 + plan §7.4 donor credit) ──────────────────────────────────
console.log('\n── Mark done (POST /requests/:id/done) ──');
const doneReq = await createReq(owner.token);
await api(`${REQ}/${doneReq.id}/accept`, { method: 'POST', token: donorB.token });
const creditBefore = await db.collection('user').findOne({ _id: new mongoose.Types.ObjectId(donorB.id) });
const doneRes = await api(`${REQ}/${doneReq.id}/done`, { method: 'POST', token: donorB.token });
check('rule 7: assigned donor marks done → 200', doneRes.status === 200, `got ${doneRes.status}`);
check('status becomes done', doneRes.json?.data?.request?.donationStatus === 'done');
const creditAfter = await db.collection('user').findOne({ _id: new mongoose.Types.ObjectId(donorB.id) });
check('plan §7.4: donationCount incremented', (creditAfter?.donationCount ?? 0) === (creditBefore?.donationCount ?? 0) + 1,
  `${creditBefore?.donationCount} → ${creditAfter?.donationCount}`);
check('plan §7.4: lastDonationDate set', creditAfter?.lastDonationDate instanceof Date);
check('done twice → 409',
  (await api(`${REQ}/${doneReq.id}/done`, { method: 'POST', token: donorB.token })).status === 409);

const assignedDone = await createReq(owner.token);
await api(`${REQ}/${assignedDone.id}/accept`, { method: 'POST', token: donorB.token });
check('rule 7: non-assigned donor marks done → 403',
  (await api(`${REQ}/${assignedDone.id}/done`, { method: 'POST', token: donorC.token })).status === 403);
check('rule 7: requester marks own inprogress done → 403',
  (await api(`${REQ}/${assignedDone.id}/done`, { method: 'POST', token: owner.token })).status === 403);
const volDone = await createReq(owner.token);
await api(`${REQ}/${volDone.id}/accept`, { method: 'POST', token: donorC.token });
check('rule 5: volunteer marks inprogress done → 200',
  (await api(`${REQ}/${volDone.id}/done`, { method: 'POST', token: volunteer.token })).status === 200);
const admDone = await createReq(owner.token);
await api(`${REQ}/${admDone.id}/accept`, { method: 'POST', token: donorC.token });
check('rule 4: admin marks inprogress done → 200',
  (await api(`${REQ}/${admDone.id}/done`, { method: 'POST', token: admin.token })).status === 200);
const pendingDone = await createReq(owner.token);
check('exact transition: pending → done → 409',
  (await api(`${REQ}/${pendingDone.id}/done`, { method: 'POST', token: admin.token })).status === 409);
check('done without token → 401',
  (await api(`${REQ}/${assignedDone.id}/done`, { method: 'POST' })).status === 401);
check('done malformed id → 400',
  (await api(`${REQ}/xyz/done`, { method: 'POST', token: donorB.token })).status === 400);
check('rule 2: blocked user done → 403',
  (await api(`${REQ}/${assignedDone.id}/done`, { method: 'POST', token: blocked.token })).status === 403);

// ── Cancel (rule 7 + requester may cancel own pending) ───────────────────────
console.log('\n── Cancel (POST /requests/:id/cancel) ──');
const cancelPending = await createReq(owner.token);
check('requester cancels own pending → 200',
  (await api(`${REQ}/${cancelPending.id}/cancel`, { method: 'POST', token: owner.token })).status === 200);
check('cancelled status stored', (await api(`${REQ}/${cancelPending.id}`, { token: owner.token })).json?.data?.request?.donationStatus === 'canceled');
const cancelOther = await createReq(owner.token);
check('rule 3: other donor cancels pending → 403',
  (await api(`${REQ}/${cancelOther.id}/cancel`, { method: 'POST', token: donorB.token })).status === 403);
check('rule 5: volunteer cancels pending → 200',
  (await api(`${REQ}/${cancelOther.id}/cancel`, { method: 'POST', token: volunteer.token })).status === 200);

const cancelInprog = await createReq(owner.token);
await api(`${REQ}/${cancelInprog.id}/accept`, { method: 'POST', token: donorB.token });
check('rule 7: assigned donor cancels inprogress → 200',
  (await api(`${REQ}/${cancelInprog.id}/cancel`, { method: 'POST', token: donorB.token })).status === 200);
const cancelInprog2 = await createReq(owner.token);
await api(`${REQ}/${cancelInprog2.id}/accept`, { method: 'POST', token: donorB.token });
check('rule 7: non-assigned donor cancels inprogress → 403',
  (await api(`${REQ}/${cancelInprog2.id}/cancel`, { method: 'POST', token: donorC.token })).status === 403);
check('rule 7: requester cancels own inprogress (not assigned) → 403',
  (await api(`${REQ}/${cancelInprog2.id}/cancel`, { method: 'POST', token: owner.token })).status === 403);
check('rule 5: volunteer cancels inprogress → 200',
  (await api(`${REQ}/${cancelInprog2.id}/cancel`, { method: 'POST', token: volunteer.token })).status === 200);
const admCancel = await createReq(owner.token);
await api(`${REQ}/${admCancel.id}/accept`, { method: 'POST', token: donorC.token });
check('rule 4: admin cancels inprogress → 200',
  (await api(`${REQ}/${admCancel.id}/cancel`, { method: 'POST', token: admin.token })).status === 200);
const cancelDone = await createReq(owner.token);
await api(`${REQ}/${cancelDone.id}/accept`, { method: 'POST', token: donorB.token });
await api(`${REQ}/${cancelDone.id}/done`, { method: 'POST', token: donorB.token });
check('terminal: cancel a done request → 409',
  (await api(`${REQ}/${cancelDone.id}/cancel`, { method: 'POST', token: donorB.token })).status === 409);
const cancelAgain = await createReq(owner.token);
await api(`${REQ}/${cancelAgain.id}/cancel`, { method: 'POST', token: owner.token });
check('terminal: cancel a canceled request → 409',
  (await api(`${REQ}/${cancelAgain.id}/cancel`, { method: 'POST', token: owner.token })).status === 409);
check('cancel without token → 401',
  (await api(`${REQ}/${cancelOther.id}/cancel`, { method: 'POST' })).status === 401);
check('cancel malformed id → 400',
  (await api(`${REQ}/bad/cancel`, { method: 'POST', token: owner.token })).status === 400);
check('rule 2: blocked user cancel → 403',
  (await api(`${REQ}/${cancelOther.id}/cancel`, { method: 'POST', token: blocked.token })).status === 403);

// ── Generic /:id/status endpoint (aliases normalised) ────────────────────────
console.log('\n── Generic status endpoint (PATCH /requests/:id/status) ──');
const st1 = await createReq(owner.token);
const stAccept = await api(`${REQ}/${st1.id}/status`, {
  method: 'PATCH', token: donorB.token, body: { donationStatus: 'inprogress' },
});
check('/status accept → 200, inprogress', stAccept.status === 200
  && stAccept.json?.data?.request?.donationStatus === 'inprogress', `got ${stAccept.status}`);
const st2 = await createReq(owner.token);
const stCancel = await api(`${REQ}/${st2.id}/status`, {
  method: 'PATCH', token: owner.token, body: { donationStatus: 'cancelled' },
});
check("alias 'cancelled' normalised to 'canceled'", stCancel.status === 200
  && stCancel.json?.data?.request?.donationStatus === 'canceled', `got ${stCancel.status}`);
check('/status targeting pending → 400 (no transition back)',
  (await api(`${REQ}/${st2.id}/status`, { method: 'PATCH', token: admin.token, body: { donationStatus: 'pending' } })).status === 400);
check('/status unknown value → 400',
  (await api(`${REQ}/${st2.id}/status`, { method: 'PATCH', token: admin.token, body: { donationStatus: 'banned' } })).status === 400);
check('/status missing body → 400',
  (await api(`${REQ}/${st2.id}/status`, { method: 'PATCH', token: admin.token, body: {} })).status === 400);
const st3 = await createReq(owner.token);
await api(`${REQ}/${st3.id}/accept`, { method: 'POST', token: donorB.token });
check('rule 7 enforced through /status too → 403',
  (await api(`${REQ}/${st3.id}/status`, { method: 'PATCH', token: donorC.token, body: { donationStatus: 'done' } })).status === 403);
const st4 = await createReq(owner.token);
const stPost = await api(`${REQ}/${st4.id}/status`, {
  method: 'POST', token: donorC.token, body: { donationStatus: 'inprogress' },
});
check('POST /:id/status also works', stPost.status === 200 && stPost.json?.data?.request?.donationStatus === 'inprogress',
  `got ${stPost.status}`);

// ── Alias mount (/api/v1/donation-requests from DEVELOPMENT_PLAN §7.4) ──────
console.log('\n── Alias mount (/api/v1/donation-requests) ──');
const aliasRoot = await api('/api/v1/donation-requests', { token: admin.token });
check('alias list → 200', aliasRoot.status === 200, `got ${aliasRoot.status}`);
const aliasMine = await api('/api/v1/donation-requests/mine', { token: owner.token });
check('alias mine → 200', aliasMine.status === 200 && aliasMine.json?.data?.requests?.length >= 1, `got ${aliasMine.status}`);
const aliasCreate = await api('/api/v1/donation-requests', {
  method: 'POST', token: owner.token, body: payload({ recipientName: 'Alias Mount Case' }),
});
check('alias create → 201', aliasCreate.status === 201, `got ${aliasCreate.status}`);
const aliasDetail = await api(`/api/v1/donation-requests/${aliasCreate.json.data.request.id}`, { token: owner.token });
check('alias detail → 200', aliasDetail.status === 200, `got ${aliasDetail.status}`);
const aliasAction = await api(`/api/v1/donation-requests/${aliasCreate.json.data.request.id}/cancel`, {
  method: 'POST', token: owner.token,
});
check('alias status action → 200', aliasAction.status === 200, `got ${aliasAction.status}`);

await mongoose.disconnect();

// ── Summary ──────────────────────────────────────────────────────────────────
const failed = results.filter((r) => !r.ok);
console.log(`\n${'='.repeat(60)}`);
console.log(`TOTAL: ${results.length}  PASS: ${results.length - failed.length}  FAIL: ${failed.length}`);
if (failed.length) {
  console.log('\nFailed:');
  failed.forEach((f) => console.log(`  ✗ ${f.name} ${f.detail}`));
  process.exit(1);
}
console.log('All donation request tests passed.');
