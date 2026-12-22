/**
 * Auth integration test suite — runs against the live server on :5000.
 * Usage: node auth-test.mjs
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
const EMAIL = `suite-${stamp}@test.dev`;
const PASSWORD = 'password123';

// ── 1. Registration ────────────────────────────────────────────────────────
console.log('\n── Registration ──');
const reg = await api('/api/v1/auth/register', {
  method: 'POST',
  body: {
    name: 'Suite Donor',
    email: EMAIL,
    password: PASSWORD,
    bloodGroup: 'A+',
    district: 'Dhaka',
    upazila: 'Mirpur',
    // hostile inputs — must be ignored
    role: 'admin',
    status: 'blocked',
    donationCount: 99,
    isFeaturedDonor: true,
  },
});
check('register returns 201', reg.status === 201, `got ${reg.status}`);
check('register returns a JWT', typeof reg.json?.data?.token === 'string' && reg.json.data.token.split('.').length === 3);
const JWT = reg.json?.data?.token;
const USER = reg.json?.data?.user;
check('role forced to donor (not admin)', USER?.role === 'donor', `got ${USER?.role}`);
check('status forced to active (not blocked)', USER?.status === 'active', `got ${USER?.status}`);
check('donationCount ignored (0 not 99)', USER?.donationCount === 0, `got ${USER?.donationCount}`);
check('isFeaturedDonor ignored (false)', USER?.isFeaturedDonor === false, `got ${USER?.isFeaturedDonor}`);
check('bloodGroup saved', USER?.bloodGroup === 'A+', `got ${USER?.bloodGroup}`);
check('district/upazila saved', USER?.district === 'Dhaka' && USER?.upazila === 'Mirpur');
check('session cookie set', (reg.headers.getSetCookie?.() || []).some((c) => c.includes('session_token')));
check('no password field in response', !JSON.stringify(reg.json).includes('password'));

// ── 2. Validation ──────────────────────────────────────────────────────────
console.log('\n── Validation ──');
const noFields = await api('/api/v1/auth/register', { method: 'POST', body: {} });
check('empty payload → 400', noFields.status === 400, `got ${noFields.status}`);
check('field errors listed', Array.isArray(noFields.json?.errors) && noFields.json.errors.length >= 3,
  JSON.stringify(noFields.json?.errors));

const badEmail = await api('/api/v1/auth/register', {
  method: 'POST', body: { name: 'X', email: 'not-an-email', password: 'password123' },
});
check('invalid email → 400', badEmail.status === 400, `got ${badEmail.status}`);

const weakPw = await api('/api/v1/auth/register', {
  method: 'POST', body: { name: 'X', email: `w-${stamp}@t.dev`, password: 'short' },
});
check('weak password → 400', weakPw.status === 400, `got ${weakPw.status}`);

const badGroup = await api('/api/v1/auth/register', {
  method: 'POST', body: { name: 'X', email: `g-${stamp}@t.dev`, password: 'password123', bloodGroup: 'Z+' },
});
check('invalid blood group → 400', badGroup.status === 400, `got ${badGroup.status}`);

const dup = await api('/api/v1/auth/register', {
  method: 'POST', body: { name: 'Dup', email: EMAIL, password: PASSWORD },
});
check('duplicate email rejected (4xx)', dup.status >= 400 && dup.status < 500, `got ${dup.status}`);
check('duplicate message is safe', !JSON.stringify(dup.json).toLowerCase().includes('hash'));

// ── 3. Login ───────────────────────────────────────────────────────────────
console.log('\n── Login ──');
const badLogin = await api('/api/v1/auth/login', {
  method: 'POST', body: { email: EMAIL, password: 'wrong-password' },
});
check('wrong password → 401', badLogin.status === 401, `got ${badLogin.status}`);
check('generic message (no user enumeration)',
  /invalid email or password/i.test(badLogin.json?.message || ''), badLogin.json?.message);

const login = await api('/api/v1/auth/login', {
  method: 'POST', body: { email: EMAIL, password: PASSWORD },
});
check('login returns 200', login.status === 200, `got ${login.status}`);
check('login returns a JWT', typeof login.json?.data?.token === 'string');
const JWT2 = login.json?.data?.token;
check('login returns same user id', login.json?.data?.user?.id === USER?.id);
check('login sets session cookie', (login.headers.getSetCookie?.() || []).some((c) => c.includes('session_token')));

// ── 4. JWT verification on a protected route ───────────────────────────────
console.log('\n── Protected route (GET /api/v1/auth/me) ──');
const noTok = await api('/api/v1/auth/me');
check('no token → 401', noTok.status === 401, `got ${noTok.status}`);

const garbage = await api('/api/v1/auth/me', { token: 'not.a.jwt' });
check('garbage token → 401', garbage.status === 401, `got ${garbage.status}`);

const wrongScheme = await api('/api/v1/auth/me', { headers: { Authorization: `Basic ${Buffer.from('a:b').toString('base64')}` } });
check('non-Bearer scheme → 401', wrongScheme.status === 401, `got ${wrongScheme.status}`);

// Tamper with the signature (flip last char of the signature segment).
const parts = JWT2.split('.');
const tampered = `${parts[0]}.${parts[1]}.${parts[2].slice(0, -2)}${parts[2].slice(-2) === 'AA' ? 'BB' : 'AA'}`;
const tamperRes = await api('/api/v1/auth/me', { token: tampered });
check('tampered signature → 401', tamperRes.status === 401, `got ${tamperRes.status}`);

// A structurally valid JWT with a wrong issuer/audience (unsigned by us).
const fakeHeader = Buffer.from(JSON.stringify({ alg: 'EdDSA', typ: 'JWT', kid: 'nope' })).toString('base64url');
const fakePayload = Buffer.from(JSON.stringify({
  sub: USER.id, iss: 'https://evil.example', aud: 'https://evil.example',
  exp: Math.floor(Date.now() / 1000) + 3600,
})).toString('base64url');
const fakeSig = Buffer.from('forged-signature-bytes').toString('base64url');
const forged = await api('/api/v1/auth/me', { token: `${fakeHeader}.${fakePayload}.${fakeSig}` });
check('forged/wrong-issuer token → 401', forged.status === 401, `got ${forged.status}`);

const good = await api('/api/v1/auth/me', { token: JWT2 });
check('valid token → 200', good.status === 200, `got ${good.status}`);
check('returns the authenticated user', good.json?.data?.user?.email === EMAIL);
check('user id matches token sub', good.json?.data?.user?.id === USER.id);
check('role returned for UI', good.json?.data?.user?.role === 'donor');

// ── 5. Blocked user ────────────────────────────────────────────────────────
console.log('\n── Blocked user ──');
const { createRequire } = await import('module');
// Anchor at this file: resolution then walks up into server/node_modules.
const require = createRequire(import.meta.url);
const mongoose = require('mongoose');
const { ensureResolvableDns } = require('../src/config/dns.js');
await ensureResolvableDns(); // same resolver fix the server applies
await mongoose.connect(process.env.DATABASE_URI);
await mongoose.connection.db.collection('user').updateOne(
  { _id: new mongoose.Types.ObjectId(USER.id) },
  { $set: { status: 'blocked' } }
);
const blocked = await api('/api/v1/auth/me', { token: JWT2 });
check('blocked user → 403', blocked.status === 403, `got ${blocked.status}`);
check('blocked message clear', /blocked/i.test(blocked.json?.message || ''), blocked.json?.message);
const blockedLogin = await api('/api/v1/auth/login', { method: 'POST', body: { email: EMAIL, password: PASSWORD } });
check('blocked user cannot log in (403)', blockedLogin.status === 403, `got ${blockedLogin.status}`);
check('blocked login message clear', /blocked/i.test(blockedLogin.json?.message || ''),
  blockedLogin.json?.message);
check('blocked login issues no token', blockedLogin.json?.data?.token === undefined);
// A wrong password on a blocked account must still be the GENERIC 401 —
// otherwise "blocked" would reveal that the account exists.
const blockedWrongPw = await api('/api/v1/auth/login', {
  method: 'POST', body: { email: EMAIL, password: 'definitely-wrong' },
});
check('blocked + wrong password → generic 401', blockedWrongPw.status === 401,
  `got ${blockedWrongPw.status}`);

// Unblock
await mongoose.connection.db.collection('user').updateOne(
  { _id: new mongoose.Types.ObjectId(USER.id) },
  { $set: { status: 'active' } }
);
const unblocked = await api('/api/v1/auth/me', { token: JWT2 });
check('unblocked again → 200', unblocked.status === 200, `got ${unblocked.status}`);

// ── 6. Logout ──────────────────────────────────────────────────────────────
console.log('\n── Logout ──');
const logout = await api('/api/v1/auth/logout', { method: 'POST' });
check('logout → 200', logout.status === 200, `got ${logout.status}`);
check('logout reports loggedOut', logout.json?.data?.loggedOut === true);

// ── 7. Better Auth native endpoints ────────────────────────────────────────
console.log('\n── Better Auth native endpoints ──');
const jwks = await api('/api/auth/jwks');
check('GET /api/auth/jwks → 200', jwks.status === 200, `got ${jwks.status}`);
check('JWKS publishes a public key', Array.isArray(jwks.json?.keys) && jwks.json.keys.length > 0,
  `keys: ${jwks.json?.keys?.length}`);
check('JWKS exposes no private key', !JSON.stringify(jwks.json).includes('privateKey'));

const noSession = await api('/api/auth/get-session');
check('get-session without cookie → null/401', noSession.json === null || noSession.status === 401,
  `status ${noSession.status}`);

// A browser POST always carries an Origin header; Better Auth's CSRF
// middleware rejects a POST whose sec-fetch-mode is present but Origin is
// missing (that is what a non-browser client without Origin hits).
const nativeLogin = await fetch(`${BASE}/api/auth/sign-in/email`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', Origin: 'http://localhost:3000' },
  body: JSON.stringify({ email: EMAIL, password: PASSWORD }),
});
check('native POST /api/auth/sign-in/email → 200', nativeLogin.status === 200, `got ${nativeLogin.status}`);
const nativeCookies = nativeLogin.headers.getSetCookie?.() || [];
const cookieHeader = nativeCookies.map((c) => c.split(';')[0]).join('; ');

// CSRF guard: an untrusted origin must be refused (requirement: trusted
// origins are only the configured client URLs).
const evilOrigin = await fetch(`${BASE}/api/auth/sign-in/email`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', Origin: 'https://evil.example' },
  body: JSON.stringify({ email: EMAIL, password: PASSWORD }),
});
check('native sign-in from untrusted origin → 403', evilOrigin.status === 403, `got ${evilOrigin.status}`);
check('untrusted origin issues no cookie', (evilOrigin.headers.getSetCookie?.() || []).length === 0);

const session = await fetch(`${BASE}/api/auth/get-session`, { headers: { cookie: cookieHeader } });
const sessionBody = await session.json().catch(() => null);
check('get-session with cookie returns the user', sessionBody?.user?.email === EMAIL,
  `email ${sessionBody?.user?.email}`);
const sessionStr = JSON.stringify(sessionBody || {});
// The session cookie is "<rawToken>.<signature>". get-session returns the
// caller's OWN raw token by design (only a cookie holder can call it), but
// the signature — derived from BETTER_AUTH_SECRET — and the secret itself
// must never appear, nor may any password material.
const cookiePairValue = cookieHeader.split('=').slice(1).join('=');
const signature = cookiePairValue.includes('.') ? cookiePairValue.split('.').slice(1).join('.') : null;
check('get-session leaks no BETTER_AUTH_SECRET',
  Boolean(process.env.BETTER_AUTH_SECRET) && !sessionStr.includes(process.env.BETTER_AUTH_SECRET));
check('get-session leaks no cookie signature (secret-derived)',
  Boolean(signature) && !sessionStr.includes(signature));
check('get-session exposes no password hash', !sessionStr.includes('$argon') && !sessionStr.includes('$2b$'));

const tokenResp = await fetch(`${BASE}/api/auth/token`, { headers: { cookie: cookieHeader } });
const tokenBody = await tokenResp.json().catch(() => null);
check('GET /api/auth/token returns a JWT', typeof tokenBody?.token === 'string');
const nativeJwt = tokenBody?.token;
if (nativeJwt) {
  const claims = JSON.parse(Buffer.from(nativeJwt.split('.')[1], 'base64url').toString());
  check('JWT sub = user id', claims.sub === USER.id, `sub ${claims.sub}`);
  check('JWT iss/aud configured', claims.iss === 'http://localhost:5000' && claims.aud === 'http://localhost:5000',
    `iss ${claims.iss}`);
  check('JWT carries role claim', claims.role === 'donor', `role ${claims.role}`);
  const nativeVerified = await api('/api/v1/auth/me', { token: nativeJwt });
  check('native JWT accepted by Express', nativeVerified.status === 200, `got ${nativeVerified.status}`);
}

// ── 8. Session revocation after logout ─────────────────────────────────────
console.log('\n── Session revocation ──');
// Prove the session is alive first, then revoke it through OUR logout
// endpoint (which forwards the cookie to Better Auth).
const aliveBefore = await fetch(`${BASE}/api/auth/get-session`, { headers: { cookie: cookieHeader } });
const aliveBody = await aliveBefore.json().catch(() => null);
check('session active before logout', aliveBody?.user?.email === EMAIL,
  `email ${aliveBody?.user?.email}`);

const realLogout = await api('/api/v1/auth/logout', { method: 'POST', headers: { cookie: cookieHeader } });
check('logout with a real session → 200', realLogout.status === 200, `got ${realLogout.status}`);
check('logout clears the session cookie',
  (realLogout.headers.getSetCookie?.() || []).some((c) => /session_token=;/.test(c)));

const afterLogout = await fetch(`${BASE}/api/auth/get-session`, { headers: { cookie: cookieHeader } });
const afterBody = await afterLogout.json().catch(() => null);
check('session revoked after logout', afterBody === null || afterBody.user === undefined,
  `body ${JSON.stringify(afterBody)?.slice(0, 60)}`);

// The JWT is stateless, but every protected route re-reads the user — and the
// session behind it is gone. Minting a fresh JWT must now fail.
const staleToken = await fetch(`${BASE}/api/auth/token`, { headers: { cookie: cookieHeader } });
const staleBody = await staleToken.json().catch(() => null);
check('cannot mint a JWT from a revoked session', typeof staleBody?.token !== 'string',
  `status ${staleToken.status}`);

await mongoose.disconnect();

// ── Summary ────────────────────────────────────────────────────────────────
const failed = results.filter((r) => !r.ok);
console.log(`\n${'='.repeat(60)}`);
console.log(`TOTAL: ${results.length}  PASS: ${results.length - failed.length}  FAIL: ${failed.length}`);
if (failed.length) {
  console.log('\nFailed:');
  failed.forEach((f) => console.log(`  ✗ ${f.name} ${f.detail}`));
  process.exit(1);
}
console.log('All auth tests passed.');
