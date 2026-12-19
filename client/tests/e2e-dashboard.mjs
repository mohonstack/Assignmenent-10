/**
 * End-to-end test for the role-based dashboard — drives a real headless Edge
 * through the Chrome DevTools Protocol using only Node's built-in
 * fetch + WebSocket (no Playwright/Puppeteer, no extra dependencies).
 *
 * Prerequisites (both servers running):
 *   server:  cd server && npm start                      (API on :5000)
 *   client:  cd client && npm run build && npm start -- -p 3001
 *
 * Run:  cd client && APP_URL=http://localhost:3001 node tests/e2e-dashboard.mjs
 *
 * What it verifies:
 *   1.  donor home — welcome message, no stats cards, empty state hides the
 *       recent section; after seeding: max 3 recent rows + View all button
 *   2.  donor is denied /dashboard/all-users and
 *       /dashboard/all-blood-donation-request (AccessDenied)
 *   3.  admin home — stat cards (donors / funding / requests) + donut + bars;
 *       role-based sidebar (All Users + All Requests, no personal pages)
 *   4.  /dashboard/all-users — search + role/status filters, block → confirm
 *       → flash, unblock, promote to volunteer via the role select, self-row
 *       actions disabled
 *   5.  volunteer home — same statistics as admin (parity), sidebar without
 *       All Users; /all-users → AccessDenied
 *   6.  volunteer on /all-blood-donation-request — requester column, status
 *       actions only (accept + cancel work), no Edit/Delete on other users'
 *       rows, never Accept on their own request
 *   7.  admin on /all-blood-donation-request — Edit visible, Delete removes
 *       the row with a confirmation modal
 *   8.  mobile drawer — hamburger below md, drawer navigation closes it,
 *       desktop sidebar hidden while the drawer is active
 *
 * Volunteers/admins are promoted through the DB (same technique as the
 * server integration suites); the volunteer in this run is the donor the
 * admin promotes through the UI, which doubles as the promote-flow test.
 */
import { spawn } from 'node:child_process';
import { mkdtemp, readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const APP = process.env.APP_URL || 'http://localhost:3001';
const API = 'http://localhost:5000';
const DEBUG_PORT = 9335;
const EDGE =
  process.env.EDGE_PATH ||
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';

const here = path.dirname(fileURLToPath(import.meta.url));
const serverDir = path.resolve(here, '..', '..', 'server');

const results = [];
function check(name, condition, detail = '') {
  results.push({ name, ok: !!condition, detail });
  console.log(`${condition ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ── CDP client ───────────────────────────────────────────────────────────────
class CDP {
  constructor(ws) {
    this.ws = ws;
    this.id = 0;
    this.pending = new Map();
    ws.addEventListener('message', (event) => {
      let msg;
      try {
        msg = JSON.parse(event.data);
      } catch {
        return;
      }
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(`${msg.error.message} ${msg.error.data || ''}`));
        else resolve(msg.result);
      }
    });
  }

  static async connect(url) {
    const ws = new WebSocket(url);
    await new Promise((resolve, reject) => {
      ws.addEventListener('open', resolve, { once: true });
      ws.addEventListener('error', reject, { once: true });
    });
    return new CDP(ws);
  }

  send(method, params = {}) {
    const id = ++this.id;
    this.ws.send(JSON.stringify({ id, method, params }));
    return new Promise((resolve, reject) => this.pending.set(id, { resolve, reject }));
  }

  async eval(expression) {
    const r = await this.send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (r.exceptionDetails) {
      throw new Error(r.exceptionDetails.exception?.description || 'evaluate failed');
    }
    return r.result?.value;
  }
}

async function waitFor(cdp, expression, timeout = 20000, label = expression) {
  const start = Date.now();
  for (;;) {
    try {
      if (await cdp.eval(`Boolean(${expression})`)) return;
    } catch {
      /* page may be mid-navigation */
    }
    if (Date.now() - start > timeout) throw new Error(`Timeout waiting for: ${label}`);
    await sleep(150);
  }
}

async function goto(cdp, pathname) {
  await cdp.send('Page.navigate', { url: APP + pathname });
  await waitFor(cdp, `document.readyState === 'complete'`, 20000, 'document ready');
}

/** Wait until React has hydrated a control (SSR HTML precedes the handlers). */
async function waitForHydration(cdp, selector, timeout = 20000, label = `${selector} hydrated`) {
  const sel = JSON.stringify(selector);
  await waitFor(
    cdp,
    `(() => { const el = document.querySelector(${sel}); return Boolean(el) && Object.keys(el).some((k) => k.startsWith('__reactProps')); })()`,
    timeout,
    label
  );
}

const q = (selector) => JSON.stringify(selector);

async function typeInto(cdp, selector, value) {
  return cdp.eval(`(() => {
    const el = document.querySelector(${q(selector)});
    if (!el) return false;
    el.focus();
    // Matching prototype per element type — mixing throws "Illegal invocation".
    const proto = el instanceof window.HTMLTextAreaElement
      ? window.HTMLTextAreaElement.prototype
      : el instanceof window.HTMLSelectElement
        ? window.HTMLSelectElement.prototype
        : window.HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(proto, 'value').set;
    setter.call(el, ${JSON.stringify(value)});
    el.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  })()`);
}

async function selectOption(cdp, selector, value) {
  return cdp.eval(`(() => {
    const el = document.querySelector(${q(selector)});
    if (!el) return false;
    el.value = ${JSON.stringify(value)};
    el.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  })()`);
}

async function click(cdp, selector) {
  return cdp.eval(`(() => {
    const el = document.querySelector(${q(selector)});
    if (!el) return false;
    el.click();
    return true;
  })()`);
}

async function textOf(cdp, selector) {
  return cdp.eval(`(document.querySelector(${q(selector)})?.textContent ?? '').trim()`);
}

async function pathOf(cdp) {
  return cdp.eval('location.pathname');
}

async function bodyIncludes(cdp, text) {
  return cdp.eval(`document.body.textContent.includes(${JSON.stringify(text)})`);
}

async function exists(cdp, selector) {
  return cdp.eval(`Boolean(document.querySelector(${q(selector)}))`);
}

/** Click a per-row action inside the request row for a given request id. */
async function clickInRow(cdp, rowId, testid) {
  return cdp.eval(`(() => {
    const row = [...document.querySelectorAll('[data-testid="request-row"]')]
      .find((r) => r.dataset.id === ${JSON.stringify(rowId)});
    const el = row && row.querySelector('[data-testid=${JSON.stringify(testid)}]');
    if (!el) return false;
    el.click();
    return true;
  })()`);
}

/** Click a control inside the user row for a given user id. */
async function clickInUserRow(cdp, userId, testid) {
  return cdp.eval(`(() => {
    const row = [...document.querySelectorAll('[data-testid="user-row"]')]
      .find((r) => r.dataset.id === ${JSON.stringify(userId)});
    const el = row && row.querySelector('[data-testid=${JSON.stringify(testid)}]');
    if (!el) return false;
    el.click();
    return true;
  })()`);
}

/** Whether a control inside a user row is disabled. */
async function disabledInUserRow(cdp, userId, testid) {
  return cdp.eval(`(() => {
    const row = [...document.querySelectorAll('[data-testid="user-row"]')]
      .find((r) => r.dataset.id === ${JSON.stringify(userId)});
    const el = row && row.querySelector('[data-testid=${JSON.stringify(testid)}]');
    return el ? el.disabled === true : null;
  })()`);
}

/** User-row attribute (data-role / data-status) for a given user id. */
async function userRowAttr(cdp, userId, attr) {
  return cdp.eval(`(() => {
    const row = [...document.querySelectorAll('[data-testid="user-row"]')]
      .find((r) => r.dataset.id === ${JSON.stringify(userId)});
    return row ? row.dataset[${JSON.stringify(attr)}] : null;
  })()`);
}

/** Request-row status for a given request id. */
async function requestRowStatus(cdp, rowId) {
  return cdp.eval(`(() => {
    const row = [...document.querySelectorAll('[data-testid="request-row"]')]
      .find((r) => r.dataset.id === ${JSON.stringify(rowId)});
    return row ? row.dataset.status : null;
  })()`);
}

// ── Edge launcher ────────────────────────────────────────────────────────────
async function launchEdge() {
  const userDataDir = await mkdtemp(path.join(os.tmpdir(), 'blood-e2e-dash-'));
  const proc = spawn(
    EDGE,
    [
      '--headless',
      '--disable-gpu',
      '--no-first-run',
      '--no-default-browser-check',
      `--remote-debugging-port=${DEBUG_PORT}`,
      `--user-data-dir=${userDataDir}`,
      'about:blank',
    ],
    { stdio: 'ignore' }
  );

  const start = Date.now();
  for (;;) {
    try {
      const res = await fetch(`http://127.0.0.1:${DEBUG_PORT}/json/list`);
      const targets = await res.json();
      const page = targets.find((t) => t.type === 'page');
      if (page?.webSocketDebuggerUrl) return { proc, wsUrl: page.webSocketDebuggerUrl };
    } catch {
      /* not up yet */
    }
    if (Date.now() - start > 20000) throw new Error('Edge DevTools endpoint did not start');
    await sleep(300);
  }
}

// ── Plain API helpers (Node side — no CORS involved) ─────────────────────────
async function apiCall(pathname, { method = 'GET', body, token } = {}) {
  const headers = {};
  if (body) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(API + pathname, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  let json = null;
  try {
    json = await res.json();
  } catch {
    /* non-JSON */
  }
  return { status: res.status, json };
}

function requestPayload(recipientName, overrides = {}) {
  return {
    requesterName: 'Dash Donor',
    recipientName,
    recipientDistrict: 'Dhaka',
    recipientUpazila: 'Mirpur',
    hospitalName: 'Dash Hospital',
    fullAddress: 'House 7, Dash Road, Dhaka',
    bloodGroup: 'O+',
    donationDate: '2027-06-01',
    donationTime: '09:00',
    requestMessage: 'Seeded by the dashboard E2E suite',
    ...overrides,
  };
}

async function registerViaApi(email, name) {
  const reg = await apiCall('/api/v1/auth/register', {
    method: 'POST',
    body: { name, email, password: 'password123', bloodGroup: 'O+', district: 'Dhaka', upazila: 'Mirpur' },
  });
  if (reg.status !== 201) throw new Error(`API register failed for ${email}: ${reg.status}`);
  const login = await apiCall('/api/v1/auth/login', {
    method: 'POST',
    body: { email, password: 'password123' },
  });
  if (login.status !== 200) throw new Error(`API login failed for ${email}: ${login.status}`);
  return { id: login.json.data.user.id, token: login.json.data.token };
}

async function seedRequest(token, recipientName) {
  const res = await apiCall('/api/v1/donations/requests', {
    method: 'POST',
    token,
    body: requestPayload(recipientName),
  });
  if (res.status !== 201) throw new Error(`seed failed: ${res.status} ${JSON.stringify(res.json)}`);
  return res.json.data.request.id;
}

/** Promote a user through the DB (server's mongoose — no role backdoor API). */
async function promoteTo(userId, role) {
  const serverRequire = createRequire(path.join(serverDir, 'package.json'));
  const mongoose = serverRequire('mongoose');
  const envText = await readFile(path.join(serverDir, '.env'), 'utf8');
  const dbUri = envText.match(/^DATABASE_URI\s*=\s*(.+)$/m)?.[1]?.trim();
  if (!dbUri) throw new Error('DATABASE_URI not found in server/.env');
  await mongoose.connect(dbUri);
  try {
    const result = await mongoose.connection.db
      .collection('user')
      .updateOne({ _id: new mongoose.Types.ObjectId(userId) }, { $set: { role } });
    if (result.modifiedCount !== 1) throw new Error(`promote ${userId} → ${role} modified nothing`);
  } finally {
    await mongoose.disconnect();
  }
}

// ── UI session helpers ───────────────────────────────────────────────────────
async function loginVia(cdp, email) {
  await goto(cdp, `/login?next=${encodeURIComponent('/dashboard')}`);
  await waitForHydration(cdp, '#login-email', 15000, 'login form');
  await typeInto(cdp, '#login-email', email);
  await typeInto(cdp, '#login-password', 'password123');
  await click(cdp, `button[type="submit"]`);
  await waitFor(cdp, `location.pathname === '/dashboard'`, 25000, `login ${email} → /dashboard`);
}

async function logoutVia(cdp) {
  await goto(cdp, '/dashboard/profile');
  await waitFor(cdp, `document.querySelector('[data-testid="logout-button"]')`, 15000, 'logout button');
  await click(cdp, `[data-testid="logout-button"]`);
  await waitFor(cdp, `location.pathname === '/login'`, 15000, 'logout → /login');
}

// ── Preconditions ────────────────────────────────────────────────────────────
async function assertServersUp() {
  const api = await fetch(`${API}/api/health`)
    .then((r) => r.ok)
    .catch(() => false);
  const web = await fetch(APP)
    .then((r) => r.ok)
    .catch(() => false);
  if (!api || !web) {
    console.error(`Servers not reachable (api=${api}, web=${web}).`);
    console.error('Start them first:  cd server && npm start   /   cd client && npm run build && npm start -- -p 3001');
    process.exit(2);
  }
}

// ── Test ─────────────────────────────────────────────────────────────────────
async function main() {
  await assertServersUp();

  const stamp = Date.now();
  const EMAIL_D = `e2e-dash-d-${stamp}@test.dev`; // donor → promoted to volunteer
  const EMAIL_A = `e2e-dash-a-${stamp}@test.dev`; // admin
  const EMAIL_O = `e2e-dash-o-${stamp}@test.dev`; // second donor (owns r5)

  // Actors + seed data (API side — fast and deterministic).
  const donor = await registerViaApi(EMAIL_D, 'Dash Donor');
  const admin = await registerViaApi(EMAIL_A, 'Dash Admin');
  const other = await registerViaApi(EMAIL_O, 'Other Donor');
  await promoteTo(admin.id, 'admin');

  const { proc, wsUrl } = await launchEdge();
  const cdp = await CDP.connect(wsUrl);
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride', {
    width: 800,
    height: 600,
    deviceScaleFactor: 1,
    mobile: false,
  });

  let donorCountFinal = null;

  try {
    // 1. Donor home — empty state ────────────────────────────────────────────
    console.log('\n── Donor home (empty) ──');
    await loginVia(cdp, EMAIL_D);
    check('login lands on /dashboard', (await cdp.eval('location.pathname')) === '/dashboard');
    await waitFor(cdp, `document.querySelector('[data-testid="donor-home"]')`, 15000, 'donor home');
    check('welcome message shows the name', await bodyIncludes(cdp, 'Welcome back, Dash Donor'));
    check('donor sees no statistics cards', !(await exists(cdp, '[data-testid="stat-donors"]')));
    await waitFor(cdp, `document.querySelector('[data-testid="dashboard-empty"]')`, 15000, 'empty state');
    check('empty state shown with no requests', await bodyIncludes(cdp, 'No donation requests yet'));
    check('recent section hidden when there are no requests',
      !(await exists(cdp, '[data-testid="recent-requests"]')));
    check('"View all requests" hidden with no requests',
      !(await exists(cdp, '[data-testid="view-all-requests"]')));

    // Sidebar: donor items only.
    check('sidebar shows My Requests', await exists(cdp, '[data-testid="nav-my-requests"]'));
    check('sidebar hides All Users from donors', !(await exists(cdp, '[data-testid="nav-all-users"]')));
    check('sidebar hides All Requests from donors',
      !(await exists(cdp, '[data-testid="nav-all-requests"]')));

    // 2. Donor denied on staff pages ─────────────────────────────────────────
    console.log('\n── Donor route guards ──');
    await goto(cdp, '/dashboard/all-users');
    await waitFor(cdp, `document.querySelector('[data-testid="access-denied"]')`, 15000, 'denied all-users');
    check('donor visiting /all-users → AccessDenied', true);
    await goto(cdp, '/dashboard/all-blood-donation-request');
    await waitFor(cdp, `document.querySelector('[data-testid="access-denied"]')`, 15000, 'denied all-requests');
    check('donor visiting /all-blood-donation-request → AccessDenied', true);

    // 3. Donor home — recent requests (max 3) ────────────────────────────────
    console.log('\n── Donor home (recent requests) ──');
    const seeded = [];
    for (let i = 1; i <= 4; i += 1) seeded.push(await seedRequest(donor.token, `Dash Recipient ${i}`));
    const otherSeed = await seedRequest(other.token, 'Other Recipient');
    check('4 requests seeded for the donor + 1 for another donor', seeded.length === 4 && Boolean(otherSeed));

    await goto(cdp, '/dashboard');
    await waitFor(cdp, `document.querySelector('[data-testid="recent-requests"]')`, 15000, 'recent section');
    await waitFor(cdp, `document.querySelectorAll('[data-testid="request-row"]').length === 3`, 15000, '3 recent rows');
    check('recent section shows at most 3 requests',
      (await cdp.eval(`document.querySelectorAll('[data-testid="request-row"]').length`)) === 3);
    check('"Showing the 3 most recent" caption', await bodyIncludes(cdp, 'Showing the 3 most recent'));
    check('"View all requests" button shown', await exists(cdp, '[data-testid="view-all-requests"]'));
    await click(cdp, `[data-testid="view-all-requests"]`);
    await waitFor(cdp, `location.pathname === '/dashboard/my-donation-requests'`, 15000, 'view all → my requests');
    await waitFor(cdp, `document.querySelectorAll('[data-testid="request-row"]').length === 4`, 15000, 'all 4 rows');
    check('View all requests → /dashboard/my-donation-requests with every row', true);

    await logoutVia(cdp);
    check('donor logout → /login', true);

    // 4. Admin home — statistics + charts ────────────────────────────────────
    console.log('\n── Admin home (statistics) ──');
    await loginVia(cdp, EMAIL_A);
    await waitFor(cdp, `document.querySelector('[data-testid="staff-home"]')`, 15000, 'staff home');
    check('admin sees the staff dashboard', true);
    const donorCount = Number(await textOf(cdp, `[data-testid="stat-donors-value"]`));
    const requestCount = Number(await textOf(cdp, `[data-testid="stat-requests-value"]`));
    check('total donors card shows an integer ≥ 1', Number.isInteger(donorCount) && donorCount >= 1,
      `got ${donorCount}`);
    check('total requests card ≥ the 5 we seeded',
      Number.isInteger(requestCount) && requestCount >= 5, `got ${requestCount}`);
    check('total funding card shows a formatted taka total (verified payments)',
      (await textOf(cdp, `[data-testid="stat-funding-value"]`)).startsWith('৳'));
    await waitFor(cdp, `document.querySelector('[data-testid="status-donut"]')`, 15000, 'status donut');
    check('status donut rendered', true);
    check('donut legend lists all 4 statuses',
      (await cdp.eval(`document.querySelectorAll('[data-testid="donut-legend"] li').length`)) === 4);
    check('donors-by-blood-group bars rendered',
      (await cdp.eval(`document.querySelectorAll('[data-testid="group-bar-row"]').length`)) >= 1);

    check('admin sidebar shows All Users', await exists(cdp, '[data-testid="nav-all-users"]'));
    check('admin sidebar shows All Requests', await exists(cdp, '[data-testid="nav-all-requests"]'));
    check('admin sidebar hides personal request pages',
      !(await exists(cdp, '[data-testid="nav-my-requests"]')) &&
      !(await exists(cdp, '[data-testid="nav-create-request"]')));

    // 5. Admin — all users page ──────────────────────────────────────────────
    console.log('\n── Admin: /dashboard/all-users ──');
    await goto(cdp, '/dashboard/all-users');
    await waitFor(cdp, `document.querySelector('[data-testid="users-table"]')`, 20000, 'users table');
    check('users table rendered', true);
    await waitFor(cdp, `document.querySelectorAll('[data-testid="user-row"]').length >= 3`, 15000, '≥3 user rows');
    check('at least 3 users listed (donor + admin + other)',
      (await cdp.eval(`document.querySelectorAll('[data-testid="user-row"]').length`)) >= 3);

    // Search by unique email → exactly that user.
    await typeInto(cdp, `[data-testid="user-search"]`, EMAIL_D);
    await click(cdp, `[data-testid="user-search-apply"]`);
    await waitFor(cdp, `document.querySelectorAll('[data-testid="user-row"]').length === 1`, 15000, 'search → 1 row');
    check('search narrows to the donor row',
      (await userRowAttr(cdp, donor.id, 'role')) === 'donor');

    // Role filter.
    await selectOption(cdp, `[data-testid="user-role-filter"]`, 'donor');
    await waitFor(cdp, `document.querySelectorAll('[data-testid="user-row"]').length === 1`, 15000, 'role filter');
    check('role=donor keeps only donor rows',
      (await cdp.eval(`[...document.querySelectorAll('[data-testid="user-row"]')].every((r) => r.dataset.role === 'donor')`)));

    await click(cdp, `[data-testid="user-filters-reset"]`);
    await waitFor(cdp, `document.querySelectorAll('[data-testid="user-row"]').length >= 3`, 15000, 'filters reset');
    check('reset restores the full list', true);

    // Block → confirm → flash → badge.
    check('block button present for the donor', await clickInUserRow(cdp, donor.id, 'block-user'));
    await waitFor(cdp, `document.querySelector('[data-testid="confirm-action"]')`, 10000, 'block confirm');
    await click(cdp, `[data-testid="confirm-action"]`);
    await waitFor(cdp, `document.body.textContent.includes('has been blocked')`, 20000, 'block flash');
    await waitFor(cdp, `[...document.querySelectorAll('[data-testid="user-row"]')]
      .some((r) => r.dataset.id === ${JSON.stringify(donor.id)} && r.dataset.status === 'blocked')`,
    20000, 'blocked badge');
    check('block → success flash + blocked badge',
      (await userRowAttr(cdp, donor.id, 'status')) === 'blocked');

    // Status filter.
    await selectOption(cdp, `[data-testid="user-status-filter"]`, 'blocked');
    await waitFor(cdp, `document.querySelectorAll('[data-testid="user-row"]').length >= 1`, 15000, 'blocked filter');
    check('status=blocked shows only blocked users',
      (await cdp.eval(`[...document.querySelectorAll('[data-testid="user-row"]')].every((r) => r.dataset.status === 'blocked')`)));

    // Unblock.
    check('unblock button present', await clickInUserRow(cdp, donor.id, 'unblock-user'));
    await waitFor(cdp, `document.querySelector('[data-testid="confirm-action"]')`, 10000, 'unblock confirm');
    await click(cdp, `[data-testid="confirm-action"]`);
    await waitFor(cdp, `document.body.textContent.includes('has been unblocked')`, 20000, 'unblock flash');
    check('unblock → success flash', true);

    await click(cdp, `[data-testid="user-filters-reset"]`);
    await waitFor(cdp, `document.querySelectorAll('[data-testid="user-row"]').length >= 3`, 15000, 'reset again');

    // Promote to volunteer via the role select + confirm dialog.
    await selectOption(cdp,
      `[data-testid="user-row"][data-id="${donor.id}"] [data-testid="user-role-select"]`, 'volunteer');
    await waitFor(cdp, `document.querySelector('[data-testid="confirm-action"]')`, 10000, 'role confirm');
    check('role dialog explains the change', await bodyIncludes(cdp, 'will become a volunteer'));
    await click(cdp, `[data-testid="confirm-action"]`);
    await waitFor(cdp, `document.body.textContent.includes('is now a volunteer')`, 20000, 'promote flash');
    await waitFor(cdp, `(() => {
      const row = [...document.querySelectorAll('[data-testid="user-row"]')]
        .find((r) => r.dataset.id === ${JSON.stringify(donor.id)});
      return Boolean(row) && row.dataset.role === 'volunteer';
    })()`, 20000, 'volunteer badge');
    check('promote → role badge shows Volunteer', true);

    // Self-row actions are disabled (server refuses self-changes too).
    check('admin cannot block themselves (button disabled)',
      (await disabledInUserRow(cdp, admin.id, 'block-user')) === true);
    check('admin cannot change their own role (select disabled)',
      (await disabledInUserRow(cdp, admin.id, 'user-role-select')) === true);

    // Capture the final donor count for the volunteer-parity comparison.
    await goto(cdp, '/dashboard');
    await waitFor(cdp, `document.querySelector('[data-testid="stat-donors-value"]')`, 15000, 'stats reload');
    donorCountFinal = await textOf(cdp, `[data-testid="stat-donors-value"]`);

    await logoutVia(cdp);

    // 6. Volunteer (the promoted donor) ──────────────────────────────────────
    console.log('\n── Volunteer ──');
    await loginVia(cdp, EMAIL_D);
    await waitFor(cdp, `document.querySelector('[data-testid="staff-home"]')`, 15000, 'volunteer staff home');
    check('volunteer sees the same statistics as the admin',
      (await textOf(cdp, `[data-testid="stat-donors-value"]`)) === donorCountFinal,
      `volunteer ${(await textOf(cdp, `[data-testid="stat-donors-value"]`))} vs admin ${donorCountFinal}`);
    check('volunteer sidebar shows All Requests', await exists(cdp, '[data-testid="nav-all-requests"]'));
    check('volunteer sidebar hides All Users', !(await exists(cdp, '[data-testid="nav-all-users"]')));
    check('volunteer sidebar hides personal request pages',
      !(await exists(cdp, '[data-testid="nav-my-requests"]')) &&
      !(await exists(cdp, '[data-testid="nav-create-request"]')));

    await goto(cdp, '/dashboard/all-users');
    await waitFor(cdp, `document.querySelector('[data-testid="access-denied"]')`, 15000, 'volunteer denied');
    check('volunteer visiting /all-users → AccessDenied', true);

    console.log('\n── Volunteer: all donation requests ──');
    await goto(cdp, '/dashboard/all-blood-donation-request');
    await waitFor(cdp, `document.querySelectorAll('[data-testid="request-row"]').length >= 1`, 20000, 'rows');
    check('volunteer sees all requests', await bodyIncludes(cdp, 'All blood donation requests'));
    check('requester column shown', await bodyIncludes(cdp, 'Requester'));

    const ownIds = new Set(seeded);
    check('no Edit on other users\' rows',
      !(await cdp.eval(`[...document.querySelectorAll('[data-testid="request-row"]')]
        .filter((r) => !${JSON.stringify([...ownIds])}.includes(r.dataset.id))
        .some((r) => r.querySelector('[data-testid="edit-request"]'))`)));
    check('no Delete on other users\' rows',
      !(await cdp.eval(`[...document.querySelectorAll('[data-testid="request-row"]')]
        .filter((r) => !${JSON.stringify([...ownIds])}.includes(r.dataset.id))
        .some((r) => r.querySelector('[data-testid="delete-request"]'))`)));
    check('never Accept on their own request',
      !(await clickInRow(cdp, seeded[1], 'accept-request')));

    // Status action 1: accept another donor's pending request.
    check('accept button on another user\'s pending request',
      await clickInRow(cdp, otherSeed, 'accept-request'));
    await waitFor(cdp, `document.querySelector('[data-testid="confirm-action"]')`, 10000, 'accept confirm');
    await click(cdp, `[data-testid="confirm-action"]`);
    await waitFor(cdp, `[...document.querySelectorAll('[data-testid="request-row"]')]
      .find((r) => r.dataset.id === ${JSON.stringify(otherSeed)})?.dataset.status === 'inprogress'`,
    20000, 'accept → inprogress');
    check('volunteer accept → inprogress', (await requestRowStatus(cdp, otherSeed)) === 'inprogress');
    check('accept flash shown', await bodyIncludes(cdp, 'you are now the assigned donor'));

    // Status action 2: cancel one of their own pending requests.
    check('cancel button on a pending request', await clickInRow(cdp, seeded[0], 'cancel-request'));
    await waitFor(cdp, `document.querySelector('[data-testid="confirm-action"]')`, 10000, 'cancel confirm');
    await click(cdp, `[data-testid="confirm-action"]`);
    await waitFor(cdp, `(() => { const row = [...document.querySelectorAll('[data-testid="request-row"]')]
      .find((r) => r.dataset.id === ${JSON.stringify(seeded[0])}); return row && row.dataset.status === 'canceled'; })()`, 20000, 'cancel → canceled');
    check('volunteer cancel → canceled', (await requestRowStatus(cdp, seeded[0])) === 'canceled');

    await logoutVia(cdp);

    // 7. Admin manages all requests (delete) ─────────────────────────────────
    console.log('\n── Admin: manage all requests ──');
    await loginVia(cdp, EMAIL_A);
    await goto(cdp, '/dashboard/all-blood-donation-request');
    await waitFor(cdp, `document.querySelectorAll('[data-testid="request-row"]').length >= 1`, 20000, 'admin rows');
    check('admin sees Edit on requests',
      (await cdp.eval(`[...document.querySelectorAll('[data-testid="request-row"]')]
        .some((r) => r.querySelector('[data-testid="edit-request"]'))`)));
    check('admin sees Delete on requests',
      (await cdp.eval(`[...document.querySelectorAll('[data-testid="request-row"]')]
        .some((r) => r.querySelector('[data-testid="delete-request"]'))`)));

    check('delete button on the target row', await clickInRow(cdp, seeded[1], 'delete-request'));
    await waitFor(cdp, `document.querySelector('[data-testid="confirm-action"]')`, 10000, 'delete confirm');
    await click(cdp, `[data-testid="confirm-action"]`);
    await waitFor(cdp, `document.body.textContent.includes('Donation request deleted')`, 20000, 'delete flash');
    await waitFor(cdp, `![...document.querySelectorAll('[data-testid="request-row"]')]
      .some((r) => r.dataset.id === ${JSON.stringify(seeded[1])})`, 20000, 'row gone');
    check('admin delete → row removed with confirmation', true);

    // 8. Mobile drawer ───────────────────────────────────────────────────────
    console.log('\n── Mobile drawer ──');
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 375,
      height: 812,
      deviceScaleFactor: 2,
      mobile: true,
    });
    await goto(cdp, '/dashboard');
    await waitFor(cdp, `document.querySelector('[data-testid="mobile-menu-button"]')?.offsetParent !== null`,
      15000, 'hamburger visible');
    check('hamburger shown below the md breakpoint', true);
    check('desktop sidebar hidden on mobile',
      (await cdp.eval(`getComputedStyle(document.querySelector('aside')).display`)) === 'none');

    await click(cdp, `[data-testid="mobile-menu-button"]`);
    await waitFor(cdp, `document.querySelector('[data-testid="mobile-drawer"]')`, 10000, 'drawer opens');
    check('hamburger opens the drawer', true);
    check('drawer contains the role-based nav',
      await exists(cdp, `[data-testid="mobile-drawer"] [data-testid="nav-all-users"]`));

    await click(cdp, `[data-testid="mobile-drawer"] [data-testid="nav-all-users"]`);
    await waitFor(cdp, `location.pathname === '/dashboard/all-users'`, 15000, 'drawer nav → all users');
    await waitFor(cdp, `!document.querySelector('[data-testid="mobile-drawer"]')`, 10000, 'drawer closes');
    check('drawer link navigates and closes the drawer', true);

    await click(cdp, `[data-testid="mobile-menu-button"]`);
    await waitFor(cdp, `document.querySelector('[data-testid="mobile-drawer"]')`, 10000, 'drawer reopens');
    await click(cdp, `[data-testid="drawer-overlay"]`);
    await waitFor(cdp, `!document.querySelector('[data-testid="mobile-drawer"]')`, 10000, 'overlay closes');
    check('overlay click closes the drawer', (await pathOf(cdp)) === '/dashboard/all-users');

    // Restore desktop metrics explicitly — clearDeviceMetricsOverride does
    // not reliably revert `mobile: true` in this Edge build.
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 800,
      height: 600,
      deviceScaleFactor: 1,
      mobile: false,
    });
    // Media queries only re-evaluate on a fresh render after the change.
    await goto(cdp, '/dashboard/all-users');
    await waitFor(cdp, `getComputedStyle(document.querySelector('aside')).display !== 'none'`, 15000,
      'desktop layout restored');
    check('desktop sidebar restored after clearing the mobile metrics', true);

    await logoutVia(cdp);
    check('final logout → /login', true);
  } finally {
    try {
      cdp.ws.close();
    } catch {
      /* ignore */
    }
    proc.kill();
  }

  // ── Summary ───────────────────────────────────────────────────────────────
  const failed = results.filter((r) => !r.ok);
  console.log(`\n${'='.repeat(60)}`);
  console.log(`TOTAL: ${results.length}  PASS: ${results.length - failed.length}  FAIL: ${failed.length}`);
  if (failed.length) {
    console.log('\nFailed:');
    failed.forEach((f) => console.log(`  ✗ ${f.name} ${f.detail}`));
    process.exit(1);
  }
  console.log('All dashboard E2E tests passed.');
  process.exit(0);
}

main().catch((err) => {
  console.error('\nE2E run failed:', err.message);
  process.exit(1);
});
