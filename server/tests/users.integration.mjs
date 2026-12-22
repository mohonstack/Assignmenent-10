/**
 * Users & profile integration test suite — runs against the live server on :5000.
 * Usage: cd server && npm start   (other terminal) && npm run test:users
 *
 * Covers the stage requirements:
 *   1-4  profile APIs, own-profile read, allowed updates, email read-only
 *   5    admin list + active/blocked filter + block/unblock
 *   6    admin changes donor → volunteer / admin
 *   7    unauthorized role changes prevented
 *   8    no self-blocking, no self-promotion
 *   9    blocked users cannot perform protected operations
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
const promotable = await makeUser(db, 'pro');
const blockedTarget = await makeUser(db, 'blk');
check('setup: 5 users created with roles',
  Boolean(admin.id && volunteer.id && donor.id && promotable.id && blockedTarget.id));

// ── 1-2. Get the authenticated user's profile ───────────────────────────────
console.log('\n── Own profile (GET /api/v1/users/me) ──');
const me = await api('/api/v1/users/me', { token: donor.token });
check('GET /me → 200', me.status === 200, `got ${me.status}`);
check('returns own id/email', me.json?.data?.user?.id === donor.id && me.json?.data?.user?.email === donor.email);
check('role/status present for UI', me.json?.data?.user?.role === 'donor' && me.json?.data?.user?.status === 'active');
check('no token → 401', (await api('/api/v1/users/me')).status === 401);
check('garbage token → 401', (await api('/api/v1/users/me', { token: 'x.y.z' })).status === 401);

// ── 3. Update name, avatar, blood group, district, upazila ──────────────────
console.log('\n── Update profile (PATCH /api/v1/users/me) ──');
const upd = await api('/api/v1/users/me', {
  method: 'PATCH', token: donor.token,
  body: { name: 'Updated Donor Name', bloodGroup: 'A-', district: 'Chattogram', upazila: 'Pahartali' },
});
check('PATCH profile → 200', upd.status === 200, `got ${upd.status}`);
check('response carries updated values',
  upd.json?.data?.user?.name === 'Updated Donor Name'
  && upd.json?.data?.user?.bloodGroup === 'A-'
  && upd.json?.data?.user?.district === 'Chattogram'
  && upd.json?.data?.user?.upazila === 'Pahartali');
const reloaded = await api('/api/v1/users/me', { token: donor.token });
check('updates persisted (re-read)', reloaded.json?.data?.user?.name === 'Updated Donor Name'
  && reloaded.json?.data?.user?.bloodGroup === 'A-');

// ── 4. Email must remain read-only ──────────────────────────────────────────
console.log('\n── Email read-only ──');
const emailAttempt = await api('/api/v1/users/me', {
  method: 'PATCH', token: donor.token,
  body: { email: `changed-${stamp}@evil.dev`, name: 'Name Plus Email Attempt' },
});
check('PATCH with email → 200 (ignored, not rejected)', emailAttempt.status === 200, `got ${emailAttempt.status}`);
check('email unchanged in response', emailAttempt.json?.data?.user?.email === donor.email,
  `got ${emailAttempt.json?.data?.user?.email}`);
check('email unchanged in DB', (await api('/api/v1/users/me', { token: donor.token })).json?.data?.user?.email === donor.email);
check('other fields in same payload still applied', emailAttempt.json?.data?.user?.name === 'Name Plus Email Attempt');

// ── Hostile fields are stripped (never client-writable) ─────────────────────
console.log('\n── Hostile field injection ──');
const inject = await api('/api/v1/users/me', {
  method: 'PATCH', token: donor.token,
  body: { name: 'Still Donor', role: 'admin', status: 'blocked', donationCount: 999, password: 'hacked123', email: `inj-${stamp}@x.dev` },
});
check('PATCH → 200 despite hostile fields', inject.status === 200, `got ${inject.status}`);
const injected = inject.json?.data?.user;
check('role NOT changed (donor)', injected?.role === 'donor', `got ${injected?.role}`);
check('status NOT changed (active)', injected?.status === 'active', `got ${injected?.status}`);
check('donationCount NOT changed (0)', injected?.donationCount === 0, `got ${injected?.donationCount}`);
check('email NOT changed', injected?.email === donor.email);
check('no password field echoed', !JSON.stringify(inject.json).includes('password'));

// Validation of allowed fields
const badGroup = await api('/api/v1/users/me', { method: 'PATCH', token: donor.token, body: { bloodGroup: 'Z+' } });
check('invalid blood group → 400', badGroup.status === 400, `got ${badGroup.status}`);
const shortName = await api('/api/v1/users/me', { method: 'PATCH', token: donor.token, body: { name: 'A' } });
check('name < 2 chars → 400', shortName.status === 400, `got ${shortName.status}`);

// Avatar upload fails cleanly while IMAGEBB_API_KEY is unset — and the save
// is all-or-nothing (name must NOT change when avatar fails).
const beforeAvatar = (await api('/api/v1/users/me', { token: donor.token })).json?.data?.user?.name;
const avatarFail = await api('/api/v1/users/me', {
  method: 'PATCH', token: donor.token,
  body: { name: 'Should Not Apply', avatar: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==' },
});
check('avatar without ImageBB key → 5xx', avatarFail.status >= 500 && avatarFail.status < 600, `got ${avatarFail.status}`);
check('avatar failure leaks no API key',
  !JSON.stringify(avatarFail.json || {}).includes(process.env.IMAGEBB_API_KEY || '__none__'));
const afterAvatar = (await api('/api/v1/users/me', { token: donor.token })).json?.data?.user?.name;
check('failed avatar save changes nothing (all-or-nothing)', afterAvatar === beforeAvatar,
  `name is "${afterAvatar}"`);

const noOp = await api('/api/v1/users/me', { method: 'PATCH', token: donor.token, body: {} });
check('empty PATCH → 200 (no-op)', noOp.status === 200, `got ${noOp.status}`);

// ── 5. Admin: list users, filter active/blocked ─────────────────────────────
console.log('\n── Admin list & filters (GET /api/v1/users) ──');
// block the dedicated target first so the filters have something to bite on
const blockTarget = await api(`/api/v1/users/${blockedTarget.id}/status`, {
  method: 'PATCH', token: admin.token, body: { status: 'blocked' },
});
check('admin blocks a user → 200', blockTarget.status === 200, `got ${blockTarget.status}`);
check('response shows status blocked', blockTarget.json?.data?.user?.status === 'blocked');

const listAdmin = await api('/api/v1/users', { token: admin.token });
check('admin lists users → 200', listAdmin.status === 200, `got ${listAdmin.status}`);
check('payload has users + meta', Array.isArray(listAdmin.json?.data?.users) && typeof listAdmin.json?.meta?.total === 'number',
  `total ${listAdmin.json?.meta?.total}`);
check('list contains our admin', listAdmin.json?.data?.users.some((u) => u.id === admin.id));
check('list response has no password/session/secret',
  !/password|session_token|argon|\$2b\$/.test(JSON.stringify(listAdmin.json)));

const listVol = await api('/api/v1/users', { token: volunteer.token });
check('volunteer can list (read-only directory) → 200', listVol.status === 200, `got ${listVol.status}`);
check('donor cannot list → 403', (await api('/api/v1/users', { token: donor.token })).status === 403);
check('no token → 401', (await api('/api/v1/users')).status === 401);

const onlyBlocked = await api('/api/v1/users?status=blocked', { token: admin.token });
check('?status=blocked returns only blocked users',
  onlyBlocked.json?.data?.users.length > 0 && onlyBlocked.json?.data?.users.every((u) => u.status === 'blocked'),
  `count ${onlyBlocked.json?.data?.users.length}`);
check('?status=blocked includes the blocked target',
  onlyBlocked.json?.data?.users.some((u) => u.id === blockedTarget.id));

const onlyActive = await api('/api/v1/users?status=active', { token: admin.token });
check('?status=active returns only active users',
  onlyActive.json?.data?.users.every((u) => u.status === 'active')
  && !onlyActive.json?.data?.users.some((u) => u.id === blockedTarget.id));

const searched = await api(`/api/v1/users?search=${encodeURIComponent(blockedTarget.email)}`, { token: admin.token });
check('?search finds by email', searched.json?.data?.users.some((u) => u.id === blockedTarget.id),
  `count ${searched.json?.data?.users.length}`);

const adminsOnly = await api('/api/v1/users?role=admin', { token: admin.token });
check('?role=admin returns only admins',
  adminsOnly.json?.data?.users.length > 0 && adminsOnly.json?.data?.users.every((u) => u.role === 'admin'));

const paged = await api('/api/v1/users?page=1&limit=2', { token: admin.token });
check('?limit=2 caps page size', paged.json?.data?.users.length <= 2, `got ${paged.json?.data?.users.length}`);
check('meta reflects pagination', paged.json?.meta?.limit === 2 && paged.json?.meta?.page === 1
  && paged.json?.meta?.totalPages === Math.max(1, Math.ceil(paged.json?.meta?.total / 2)));

check('invalid status filter → 400', (await api('/api/v1/users?status=maybe', { token: admin.token })).status === 400);
check('non-numeric page → 400', (await api('/api/v1/users?page=abc', { token: admin.token })).status === 400);

// ── User detail ─────────────────────────────────────────────────────────────
console.log('\n── User detail (GET /api/v1/users/:id) ──');
const detail = await api(`/api/v1/users/${donor.id}`, { token: admin.token });
check('admin fetches detail → 200', detail.status === 200, `got ${detail.status}`);
check('detail email matches', detail.json?.data?.user?.email === donor.email);
check('volunteer can fetch detail → 200', (await api(`/api/v1/users/${donor.id}`, { token: volunteer.token })).status === 200);
check('donor cannot fetch detail → 403', (await api(`/api/v1/users/${donor.id}`, { token: donor.token })).status === 403);
check('malformed id → 400', (await api('/api/v1/users/not-an-id', { token: admin.token })).status === 400);
check('valid but missing id → 404',
  (await api('/api/v1/users/000000000000000000000000', { token: admin.token })).status === 404);

// ── 6. Admin changes donor → volunteer / admin ──────────────────────────────
console.log('\n── Role changes (PATCH /api/v1/users/:id/role) ──');
const toVolunteer = await api(`/api/v1/users/${promotable.id}/role`, {
  method: 'PATCH', token: admin.token, body: { role: 'volunteer' },
});
check('admin: donor → volunteer → 200', toVolunteer.status === 200, `got ${toVolunteer.status}`);
check('role is volunteer in response', toVolunteer.json?.data?.user?.role === 'volunteer');
const volMe = await api('/api/v1/users/me', { token: promotable.token });
check('role change visible on their next /me', volMe.json?.data?.user?.role === 'volunteer');

const toAdmin = await api(`/api/v1/users/${promotable.id}/role`, {
  method: 'PATCH', token: admin.token, body: { role: 'admin' },
});
check('admin: → admin → 200', toAdmin.status === 200 && toAdmin.json?.data?.user?.role === 'admin',
  `got ${toAdmin.status} ${toAdmin.json?.data?.user?.role}`);
const nowAdminList = await api('/api/v1/users', { token: promotable.token });
check('promoted admin can now list users → 200', nowAdminList.status === 200, `got ${nowAdminList.status}`);

check('invalid role → 400',
  (await api(`/api/v1/users/${donor.id}/role`, { method: 'PATCH', token: admin.token, body: { role: 'superuser' } })).status === 400);
check('missing role → 400',
  (await api(`/api/v1/users/${donor.id}/role`, { method: 'PATCH', token: admin.token, body: {} })).status === 400);
check('unknown user → 404',
  (await api('/api/v1/users/000000000000000000000000/role', { method: 'PATCH', token: admin.token, body: { role: 'admin' } })).status === 404);

// ── 7. Prevent unauthorized role changes ────────────────────────────────────
console.log('\n── Unauthorized role changes ──');
check('volunteer cannot change roles → 403',
  (await api(`/api/v1/users/${donor.id}/role`, { method: 'PATCH', token: volunteer.token, body: { role: 'admin' } })).status === 403);
check('donor cannot change roles → 403',
  (await api(`/api/v1/users/${volunteer.id}/role`, { method: 'PATCH', token: donor.token, body: { role: 'admin' } })).status === 403);
check('no token cannot change roles → 401',
  (await api(`/api/v1/users/${donor.id}/role`, { method: 'PATCH', body: { role: 'admin' } })).status === 401);
const roleStillDonor = await api('/api/v1/users/me', { token: donor.token });
check('donor role unchanged after attempts', roleStillDonor.json?.data?.user?.role === 'donor');

// ── 8. Prevent self-promotion / self-blocking ───────────────────────────────
console.log('\n── Self-protection ──');
const selfRole = await api(`/api/v1/users/${admin.id}/role`, {
  method: 'PATCH', token: admin.token, body: { role: 'donor' },
});
check('admin cannot change own role → 403', selfRole.status === 403, `got ${selfRole.status}`);
const selfRoleMsg = selfRole.json?.message || '';
check('self-role message explains the rule', /your own role/i.test(selfRoleMsg), selfRoleMsg);
check('admin still admin afterwards', (await api('/api/v1/users/me', { token: admin.token })).json?.data?.user?.role === 'admin');

const selfBlock = await api(`/api/v1/users/${admin.id}/status`, {
  method: 'PATCH', token: admin.token, body: { status: 'blocked' },
});
check('admin cannot block themselves → 403', selfBlock.status === 403, `got ${selfBlock.status}`);
check('admin still active afterwards', (await api('/api/v1/users/me', { token: admin.token })).json?.data?.user?.status === 'active');

check('volunteer cannot block anyone → 403',
  (await api(`/api/v1/users/${donor.id}/status`, { method: 'PATCH', token: volunteer.token, body: { status: 'blocked' } })).status === 403);
check('donor cannot block anyone → 403',
  (await api(`/api/v1/users/${volunteer.id}/status`, { method: 'PATCH', token: donor.token, body: { status: 'blocked' } })).status === 403);
check('invalid status value → 400',
  (await api(`/api/v1/users/${donor.id}/status`, { method: 'PATCH', token: admin.token, body: { status: 'banned' } })).status === 400);

// Unblock the filter target again
const unblock = await api(`/api/v1/users/${blockedTarget.id}/status`, {
  method: 'PATCH', token: admin.token, body: { status: 'active' },
});
check('admin unblocks a user → 200 + active', unblock.status === 200 && unblock.json?.data?.user?.status === 'active',
  `got ${unblock.status}`);

// ── 9. Blocked users cannot perform protected operations ────────────────────
console.log('\n── Blocked user rejected everywhere ──');
// Block the VOLUNTEER: if they still get a role-shaped error, the blocked
// check is not running first — this isolates requirement 9 from requirement 7.
await api(`/api/v1/users/${volunteer.id}/status`, { method: 'PATCH', token: admin.token, body: { status: 'blocked' } });

const blockedMe = await api('/api/v1/users/me', { token: volunteer.token });
check('blocked: GET /users/me → 403', blockedMe.status === 403, `got ${blockedMe.status}`);
check('blocked: error message mentions blocked', /blocked/i.test(blockedMe.json?.message || ''), blockedMe.json?.message);
check('blocked: PATCH /users/me → 403',
  (await api('/api/v1/users/me', { method: 'PATCH', token: volunteer.token, body: { name: 'Nope' } })).status === 403);
check('blocked: GET /users (list) → 403',
  (await api('/api/v1/users', { token: volunteer.token })).status === 403);
check('blocked: GET /auth/me → 403',
  (await api('/api/v1/auth/me', { token: volunteer.token })).status === 403);
check('blocked: GET user detail → 403',
  (await api(`/api/v1/users/${donor.id}`, { token: volunteer.token })).status === 403);
check('blocked: cannot change roles → 403',
  (await api(`/api/v1/users/${donor.id}/role`, { method: 'PATCH', token: volunteer.token, body: { role: 'admin' } })).status === 403);
check('blocked: cannot block others → 403',
  (await api(`/api/v1/users/${donor.id}/status`, { method: 'PATCH', token: volunteer.token, body: { status: 'blocked' } })).status === 403);
const blockedLogin = await api('/api/v1/auth/login', { method: 'POST', body: { email: volunteer.email, password: PASSWORD } });
check('blocked: login refused → 403', blockedLogin.status === 403, `got ${blockedLogin.status}`);

// Unblock → everything works again (proves the guard is status-driven).
await api(`/api/v1/users/${volunteer.id}/status`, { method: 'PATCH', token: admin.token, body: { status: 'active' } });
check('after unblock: /users/me → 200 again',
  (await api('/api/v1/users/me', { token: volunteer.token })).status === 200);
check('after unblock: list → 200 again',
  (await api('/api/v1/users', { token: volunteer.token })).status === 200);

await mongoose.disconnect();

// ── Summary ─────────────────────────────────────────────────────────────────
const failed = results.filter((r) => !r.ok);
console.log(`\n${'='.repeat(60)}`);
console.log(`TOTAL: ${results.length}  PASS: ${results.length - failed.length}  FAIL: ${failed.length}`);
if (failed.length) {
  console.log('\nFailed:');
  failed.forEach((f) => console.log(`  ✗ ${f.name} ${f.detail}`));
  process.exit(1);
}
console.log('All user management tests passed.');
