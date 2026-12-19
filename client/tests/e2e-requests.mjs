/**
 * End-to-end test for the donation request module — drives a real headless
 * Edge through the Chrome DevTools Protocol using only Node's built-in
 * fetch + WebSocket (no Playwright/Puppeteer, no extra dependencies).
 *
 * Prerequisites (both servers running):
 *   server:  cd server && npm start                 (API on :5000)
 *   client:  cd client && npm run build && npm start (web on :3000)
 *
 * Run:  cd client && node tests/e2e-requests.mjs
 *
 * What it verifies:
 *   1.  register through the UI, navigate via the new dashboard nav links
 *   2.  create form: client validation blocks an empty submit, disabled
 *       requester email, success flash + row on "My donation requests"
 *   3.  list: status filter, free-text search, reset, pagination (page 2)
 *   4.  edit form prefilled → save → success alert → value in the table
 *   5.  delete through the confirmation modal → flash + row gone
 *   6.  detail page as the owner: Edit/Delete/Cancel, never Accept/Done
 *   7.  signed-out detail page → sign-in CTA
 *   8.  login ?next= redirect → second donor accepts (modal) → inprogress
 *       with the assigned donor shown, then marks done
 *   9.  third donor: no actions on a done request; sees Accept but not
 *       Cancel/Edit on someone else's pending request (rules 3, 6)
 *   10. volunteer (rule 5): no Edit/Delete, status actions only → cancels
 *   11. admin (rule 4): full action set → accepts
 *   12. logout → /login
 *
 * Volunteers/admins are promoted through the DB (same technique as the
 * server integration suites) — there is no self-service role escalation.
 */
import { spawn } from 'node:child_process';
import { mkdtemp, readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const APP = process.env.APP_URL || 'http://localhost:3001';
const API = 'http://localhost:5000';
const DEBUG_PORT = 9334;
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

/**
 * Wait until React has hydrated a form control. SSR HTML contains the inputs
 * long before React attaches its onChange/onSubmit handlers — typing or
 * clicking during that window silently does nothing (no state update, no
 * request). React marks managed nodes with an own `__reactProps*` key.
 */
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
    // Use the matching prototype — the value setter is per-element-type
    // (inputs, textareas and selects each have their own; mixing throws
    // "Illegal invocation").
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

async function rowCount(cdp) {
  return cdp.eval(`document.querySelectorAll('[data-testid="request-row"]').length`);
}

async function bodyIncludes(cdp, text) {
  return cdp.eval(`document.body.textContent.includes(${JSON.stringify(text)})`);
}

/** Click a per-row action button inside the row for a specific request id. */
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

async function buttonExists(cdp, testid) {
  return cdp.eval(`Boolean(document.querySelector('[data-testid=${JSON.stringify(testid)}]'))`);
}

// ── Edge launcher ────────────────────────────────────────────────────────────
async function launchEdge() {
  const userDataDir = await mkdtemp(path.join(os.tmpdir(), 'blood-e2e-req-'));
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

function requestPayload(overrides = {}) {
  return {
    requesterName: 'E2E Owner',
    recipientName: 'Seeded Recipient',
    recipientDistrict: 'Dhaka',
    recipientUpazila: 'Mirpur',
    hospitalName: 'Seeded Hospital',
    fullAddress: 'House 1, Road 1, Dhaka',
    bloodGroup: 'O+',
    donationDate: '2027-04-01',
    donationTime: '10:00',
    requestMessage: 'Seeded by the E2E suite',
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
    console.error('Start them first:  cd server && npm start   /   cd client && npm run build && npm start');
    process.exit(2);
  }
}

// ── Test ─────────────────────────────────────────────────────────────────────
async function main() {
  await assertServersUp();

  const stamp = Date.now();
  const EMAIL_A = `e2e-req-a-${stamp}@test.dev`;
  const PASSWORD = 'password123';

  const { proc, wsUrl } = await launchEdge();
  const cdp = await CDP.connect(wsUrl);
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');

  try {
    // 1. Register the owner through the UI ───────────────────────────────────
    console.log('\n── Register owner (UI) ──');
    await goto(cdp, '/register');
    await waitForHydration(cdp, '#reg-name', 20000, 'register form hydrated');
    await typeInto(cdp, '#reg-name', 'E2E Owner');
    await typeInto(cdp, '#reg-email', EMAIL_A);
    await typeInto(cdp, '#reg-password', PASSWORD);
    await selectOption(cdp, '#reg-blood-group', 'O+');
    await typeInto(cdp, '#reg-district', 'Dhaka');
    await typeInto(cdp, '#reg-upazila', 'Mirpur');
    await click(cdp, `button[type="submit"]`);
    await waitFor(cdp, `location.pathname === '/dashboard/profile'`, 25000, 'redirect after register');
    check('register → /dashboard/profile', true);
    const tokenA = await cdp.eval(`localStorage.getItem('blood_donation_token')`);
    check('JWT stored for API seeding', Boolean(tokenA));

    // 2. Dashboard nav links ─────────────────────────────────────────────────
    console.log('\n── Dashboard nav ──');
    await click(cdp, `[data-testid="nav-my-requests"]`);
    await waitFor(cdp, `location.pathname === '/dashboard/my-donation-requests'`, 15000, 'nav → my requests');
    check('nav "My Requests" → /dashboard/my-donation-requests', true);
    await waitFor(cdp, `document.querySelector('[data-testid="requests-empty"]')`, 15000, 'empty state');
    check('empty state for a fresh account', await bodyIncludes(cdp, 'No donation requests yet'));
    await click(cdp, `[data-testid="create-request-link"]`);
    await waitFor(cdp, `location.pathname === '/dashboard/create-donation-request'`, 15000, 'link → create page');
    check('"New request" → create page', true);

    // 3. Create through the UI (validation first) ────────────────────────────
    console.log('\n── Create request (UI) ──');
    await waitForHydration(cdp, '#req-recipient-name', 15000, 'create form hydrated');
    check('requester email is read-only (server-owned)', await cdp.eval(`document.querySelector('#req-requester-email').disabled === true`));
    check('create form explains the pending default', await bodyIncludes(cdp, 'start as'));

    await click(cdp, `[data-testid="request-submit"]`);
    await waitFor(cdp, `document.querySelector('#req-recipient-name-error')`, 10000, 'client validation error');
    check('empty submit blocked by client validation', (await pathOf(cdp)) === '/dashboard/create-donation-request');
    check('validation marks required fields', await bodyIncludes(cdp, 'is required'));

    await typeInto(cdp, '#req-recipient-name', 'E2E Recipient');
    await selectOption(cdp, '#req-blood-group', 'O+');
    await typeInto(cdp, '#req-recipient-district', 'Dhaka');
    await typeInto(cdp, '#req-recipient-upazila', 'Mirpur');
    await typeInto(cdp, '#req-hospital-name', 'E2E Hospital');
    await typeInto(cdp, '#req-full-address', 'House 42, E2E Road, Dhaka');
    await typeInto(cdp, '#req-donation-date', '2027-05-20');
    await typeInto(cdp, '#req-donation-time', '11:30');
    await typeInto(cdp, '#req-request-message', 'Created by the E2E suite');
    await click(cdp, `[data-testid="request-submit"]`);
    await waitFor(cdp, `location.pathname === '/dashboard/my-donation-requests'`, 25000, 'redirect after create');
    await waitFor(cdp, `document.querySelector('[data-testid="request-row"]')`, 15000, 'row after create');
    check('create → my requests with the new row', true);
    check('success flash after create', await bodyIncludes(cdp, 'Donation request created'));
    check('new request shows the pending badge',
      (await cdp.eval(`document.querySelector('[data-testid="request-row"]').dataset.status`)) === 'pending');

    // 4. Status filter on the single row ─────────────────────────────────────
    console.log('\n── Filters ──');
    await selectOption(cdp, `[data-testid="filter-status"]`, 'pending');
    await waitFor(cdp, `document.querySelectorAll('[data-testid="request-row"]').length === 1`, 10000, 'pending filter');
    check('status=pending keeps the row', true);
    await selectOption(cdp, `[data-testid="filter-status"]`, 'done');
    await waitFor(cdp, `document.querySelector('[data-testid="requests-empty"]')`, 10000, 'done filter empty');
    check('status=done → no rows', true);
    await click(cdp, `[data-testid="filter-reset"]`);
    await waitFor(cdp, `document.querySelectorAll('[data-testid="request-row"]').length === 1`, 10000, 'reset filter');
    check('reset restores the row', true);

    // 5. Seed 5 more requests → search + pagination ──────────────────────────
    console.log('\n── Seeding + pagination ──');
    const seeded = [];
    for (let i = 2; i <= 6; i += 1) {
      const res = await apiCall('/api/v1/donations/requests', {
        method: 'POST',
        token: tokenA,
        body: requestPayload({ recipientName: `Seeded Recipient ${i}` }),
      });
      if (res.status !== 201) throw new Error(`seed ${i} failed: ${res.status}`);
      seeded.push(res.json.data.request.id);
    }
    check('5 requests seeded through the API', seeded.length === 5);
    // Rows created behind the page's back don't refetch on their own — reload.
    await goto(cdp, '/dashboard/my-donation-requests');
    await waitFor(cdp, `document.querySelectorAll('[data-testid="request-row"]').length === 5`, 15000, 'page 1 rows');
    check('page 1 shows 5 rows (page size 5)', (await rowCount(cdp)) === 5);
    check('pagination info page 1',
      (await textOf(cdp, `[data-testid="pagination-info"]`)) === 'Page 1 of 2 · 6 requests',
      await textOf(cdp, `[data-testid="pagination-info"]`));

    await typeInto(cdp, `[data-testid="filter-search"]`, 'No Such Person');
    await click(cdp, `[data-testid="filter-apply"]`);
    await waitFor(cdp, `document.querySelector('[data-testid="requests-empty"]')`, 10000, 'search empty');
    check('search with no matches → empty state', true);
    await typeInto(cdp, `[data-testid="filter-search"]`, 'E2E Recipient');
    await click(cdp, `[data-testid="filter-apply"]`);
    await waitFor(cdp, `document.querySelectorAll('[data-testid="request-row"]').length === 1`, 10000, 'search match');
    check('search finds only the UI-created request', (await rowCount(cdp)) === 1);
    await click(cdp, `[data-testid="filter-reset"]`);
    await waitFor(cdp, `document.querySelectorAll('[data-testid="request-row"]').length === 5`, 10000, 'reset again');
    check('reset after search → 5 rows', true);

    await click(cdp, `[data-testid="page-2"]`);
    await waitFor(cdp, `document.querySelectorAll('[data-testid="request-row"]').length === 1`, 10000, 'page 2 rows');
    check('page 2 shows the remaining row', (await rowCount(cdp)) === 1);
    check('pagination info page 2',
      (await textOf(cdp, `[data-testid="pagination-info"]`)) === 'Page 2 of 2 · 6 requests',
      await textOf(cdp, `[data-testid="pagination-info"]`));
    const r1Id = await cdp.eval(`document.querySelector('[data-testid="request-row"]').dataset.id`);
    check('captured the UI-created request id', Boolean(r1Id));

    // 6. Edit through the UI (prefilled → save → success) ────────────────────
    console.log('\n── Edit request (UI) ──');
    await clickInRow(cdp, r1Id, 'edit-request');
    await waitFor(cdp, `location.pathname === '/dashboard/edit-donation-request/${r1Id}'`, 15000, 'edit page');
    await waitForHydration(cdp, '#req-hospital-name', 15000, 'edit form hydrated');
    check('edit form prefilled from the API',
      (await cdp.eval(`document.querySelector('#req-hospital-name').value`)) === 'E2E Hospital');
    await typeInto(cdp, '#req-hospital-name', 'E2E Hospital Updated');
    await click(cdp, `[data-testid="request-submit"]`);
    await waitFor(cdp, `document.body.textContent.includes('Donation request updated')`, 20000, 'save success');
    check('save shows the success alert', await bodyIncludes(cdp, 'Donation request updated'));
    await click(cdp, `[data-testid="back-to-my-requests"]`);
    await waitFor(cdp, `location.pathname === '/dashboard/my-donation-requests'`, 15000, 'back to list');
    // Fresh mount → page 1 (5 rows); the edited request is the oldest → page 2.
    await waitFor(cdp, `document.querySelectorAll('[data-testid="request-row"]').length === 5`, 15000, 'page 1 after edit');
    await click(cdp, `[data-testid="page-2"]`);
    await waitFor(cdp, `document.querySelectorAll('[data-testid="request-row"]').length === 1`, 15000, 'page 2 after edit');
    check('edited value visible in the table', await bodyIncludes(cdp, 'E2E Hospital Updated'));

    // 7. Delete through the confirmation modal ───────────────────────────────
    console.log('\n── Delete request (modal) ──');
    await click(cdp, `[data-testid="page-1"]`);
    await waitFor(cdp, `document.querySelectorAll('[data-testid="request-row"]').length === 5`, 15000, 'back to page 1');
    const deletedId = seeded[0];
    check('row to delete is present', await clickInRow(cdp, deletedId, 'delete-request'));
    await waitFor(cdp, `document.querySelector('[data-testid="confirm-action"]')`, 10000, 'delete confirm modal');
    check('confirmation modal appears', await bodyIncludes(cdp, 'permanently removed'));
    await click(cdp, `[data-testid="confirm-action"]`);
    await waitFor(cdp, `!document.querySelector('[data-testid="request-row"][data-id="${deletedId}"]')`, 20000, 'row gone');
    check('row removed after confirming', true);
    check('delete flash shown', await bodyIncludes(cdp, 'Donation request deleted'));
    // The table AND pagination are hidden while reload() runs (loading=true),
    // so the row-gone wait above can pass mid-reload — wait for the
    // recalculated info line to come back before asserting on it.
    await waitFor(cdp, `document.querySelector('[data-testid="pagination-info"]')?.textContent.includes('Page 1 of 1 · 5 requests')`, 15000, 'pagination recalculated');
    check('pagination recalculated to 1 page',
      (await textOf(cdp, `[data-testid="pagination-info"]`)) === 'Page 1 of 1 · 5 requests',
      await textOf(cdp, `[data-testid="pagination-info"]`));

    // 8. Owner's detail page permissions ─────────────────────────────────────
    console.log('\n── Detail page as the owner ──');
    await goto(cdp, `/donation-requests/${r1Id}`);
    await waitFor(cdp, `document.querySelector('[data-testid="request-actions"]')`, 20000, 'detail actions');
    check('detail shows the recipient', await bodyIncludes(cdp, 'E2E Recipient'));
    check('owner sees Edit', await buttonExists(cdp, 'edit-request'));
    check('owner sees Delete', await buttonExists(cdp, 'delete-request'));
    check('owner sees Cancel (own pending)', await buttonExists(cdp, 'cancel-request'));
    check('owner never sees Accept (own request)', !(await buttonExists(cdp, 'accept-request')));
    check('owner never sees Done while pending', !(await buttonExists(cdp, 'mark-done')));

    // 9. Signed-out visitor → sign-in CTA ────────────────────────────────────
    console.log('\n── Signed-out detail page ──');
    await cdp.eval(`localStorage.clear(); true`);
    await goto(cdp, `/donation-requests/${r1Id}`);
    await waitFor(cdp, `document.querySelector('[data-testid="login-button"]')`, 20000, 'sign-in CTA');
    check('signed-out visitor gets the sign-in CTA', true);
    check('CTA does not leak request data', !(await bodyIncludes(cdp, 'E2E Recipient')));

    // 10. Second donor: login with ?next= → accept → done ────────────────────
    console.log('\n── Donor B accepts + marks done ──');
    await registerViaApi(`e2e-req-b-${stamp}@test.dev`, 'E2E Donor B');
    await goto(cdp, `/login?next=${encodeURIComponent(`/donation-requests/${r1Id}`)}`);
    await waitForHydration(cdp, '#login-email', 15000, 'login form');
    await typeInto(cdp, '#login-email', `e2e-req-b-${stamp}@test.dev`);
    await typeInto(cdp, '#login-password', PASSWORD);
    await click(cdp, `button[type="submit"]`);
    await waitFor(cdp, `location.pathname === '/donation-requests/${r1Id}'`, 25000, '?next redirect');
    check('login ?next= returns to the request page', true);

    await waitFor(cdp, `document.querySelector('[data-testid="accept-request"]')`, 15000, 'accept button');
    check('stranger sees Accept on pending (rule 6)', true);
    check('stranger sees no Cancel (rule 3)', !(await buttonExists(cdp, 'cancel-request')));
    check('stranger sees no Edit/Delete (rule 3)', !(await buttonExists(cdp, 'edit-request')) && !(await buttonExists(cdp, 'delete-request')));

    await click(cdp, `[data-testid="accept-request"]`);
    await waitFor(cdp, `document.querySelector('[data-testid="confirm-action"]')`, 10000, 'accept confirm modal');
    await click(cdp, `[data-testid="confirm-action"]`);
    await waitFor(cdp, `document.querySelector('[data-testid="status-badge"]').dataset.status === 'inprogress'`, 20000, 'inprogress badge');
    check('accept → inprogress badge', true);
    check('assigned donor shown on the page', await bodyIncludes(cdp, 'Assigned to'));
    check('assigned donor is donor B', await bodyIncludes(cdp, 'E2E Donor B'));
    check('accept flash shown', await bodyIncludes(cdp, 'Request accepted'));
    check('Accept disappears after accepting', !(await buttonExists(cdp, 'accept-request')));
    check('assigned donor now sees Done', await buttonExists(cdp, 'mark-done'));
    check('assigned donor now sees Cancel', await buttonExists(cdp, 'cancel-request'));

    await click(cdp, `[data-testid="mark-done"]`);
    await waitFor(cdp, `document.querySelector('[data-testid="confirm-action"]')`, 10000, 'done confirm modal');
    await click(cdp, `[data-testid="confirm-action"]`);
    await waitFor(cdp, `document.querySelector('[data-testid="status-badge"]').dataset.status === 'done'`, 20000, 'done badge');
    check('mark done → done badge', true);
    check('done flash shown', await bodyIncludes(cdp, 'Donation marked as done'));
    check('no actions left on a done request',
      !(await buttonExists(cdp, 'mark-done')) && !(await buttonExists(cdp, 'cancel-request')));

    // 11. Third donor: terminal request + someone else's pending request ─────
    console.log('\n── Donor C permissions ──');
    await registerViaApi(`e2e-req-c-${stamp}@test.dev`, 'E2E Donor C');
    const r7 = (await apiCall('/api/v1/donations/requests', {
      method: 'POST',
      token: tokenA,
      body: requestPayload({ recipientName: 'E2E Stranger Case' }),
    })).json.data.request.id;
    const r8 = (await apiCall('/api/v1/donations/requests', {
      method: 'POST',
      token: tokenA,
      body: requestPayload({ recipientName: 'E2E Admin Case' }),
    })).json.data.request.id;
    check('two more pending requests seeded', Boolean(r7 && r8));

    await goto(cdp, `/login?next=${encodeURIComponent(`/donation-requests/${r1Id}`)}`);
    await waitForHydration(cdp, '#login-email', 15000, 'login form (C)');
    await typeInto(cdp, '#login-email', `e2e-req-c-${stamp}@test.dev`);
    await typeInto(cdp, '#login-password', PASSWORD);
    await click(cdp, `button[type="submit"]`);
    await waitFor(cdp, `location.pathname === '/donation-requests/${r1Id}'`, 25000, 'C on done request');
    await waitFor(cdp, `document.querySelector('[data-testid="request-actions"]')`, 15000, 'actions for C');
    check('third donor: no actions on a done request',
      !(await buttonExists(cdp, 'accept-request')) &&
      !(await buttonExists(cdp, 'mark-done')) &&
      !(await buttonExists(cdp, 'cancel-request')) &&
      !(await buttonExists(cdp, 'edit-request')) &&
      !(await buttonExists(cdp, 'delete-request')));

    await goto(cdp, `/donation-requests/${r7}`);
    await waitFor(cdp, `document.querySelector('[data-testid="request-actions"]')`, 15000, 'actions on pending for C');
    check("third donor sees Accept on someone else's pending (rule 6)", await buttonExists(cdp, 'accept-request'));
    check("third donor cannot Cancel someone else's pending (rule 3)", !(await buttonExists(cdp, 'cancel-request')));
    check('third donor cannot Edit/Delete (rule 3)', !(await buttonExists(cdp, 'edit-request')) && !(await buttonExists(cdp, 'delete-request')));

    // 12. Volunteer (rule 5): status actions only ────────────────────────────
    console.log('\n── Volunteer permissions (rule 5) ──');
    const volunteer = await registerViaApi(`e2e-req-v-${stamp}@test.dev`, 'E2E Volunteer');
    await promoteTo(volunteer.id, 'volunteer');
    check('volunteer promoted through the DB', true);

    await goto(cdp, `/login?next=${encodeURIComponent(`/donation-requests/${r7}`)}`);
    await waitForHydration(cdp, '#login-email', 15000, 'login form (V)');
    await typeInto(cdp, '#login-email', `e2e-req-v-${stamp}@test.dev`);
    await typeInto(cdp, '#login-password', PASSWORD);
    await click(cdp, `button[type="submit"]`);
    await waitFor(cdp, `location.pathname === '/donation-requests/${r7}'`, 25000, 'V on pending request');
    await waitFor(cdp, `document.querySelector('[data-testid="request-actions"]')`, 15000, 'actions for V');
    check('volunteer sees no Edit (rule 5)', !(await buttonExists(cdp, 'edit-request')));
    check('volunteer sees no Delete (rule 5)', !(await buttonExists(cdp, 'delete-request')));
    check('volunteer sees status actions', await buttonExists(cdp, 'accept-request') && await buttonExists(cdp, 'cancel-request'));

    await click(cdp, `[data-testid="cancel-request"]`);
    await waitFor(cdp, `document.querySelector('[data-testid="confirm-action"]')`, 10000, 'cancel confirm modal (V)');
    await click(cdp, `[data-testid="confirm-action"]`);
    await waitFor(cdp, `document.querySelector('[data-testid="status-badge"]').dataset.status === 'canceled'`, 20000, 'canceled badge');
    check('volunteer cancel → canceled badge', true);
    check('volunteer cancel flash', await bodyIncludes(cdp, 'Donation request canceled'));

    // 13. Admin (rule 4): full action set ────────────────────────────────────
    console.log('\n── Admin permissions (rule 4) ──');
    const admin = await registerViaApi(`e2e-req-d-${stamp}@test.dev`, 'E2E Admin');
    await promoteTo(admin.id, 'admin');
    check('admin promoted through the DB', true);

    await goto(cdp, `/login?next=${encodeURIComponent(`/donation-requests/${r8}`)}`);
    await waitForHydration(cdp, '#login-email', 15000, 'login form (A)');
    await typeInto(cdp, '#login-email', `e2e-req-d-${stamp}@test.dev`);
    await typeInto(cdp, '#login-password', PASSWORD);
    await click(cdp, `button[type="submit"]`);
    await waitFor(cdp, `location.pathname === '/donation-requests/${r8}'`, 25000, 'admin on pending request');
    await waitFor(cdp, `document.querySelector('[data-testid="request-actions"]')`, 15000, 'actions for admin');
    check('admin sees Edit on any request (rule 4)', await buttonExists(cdp, 'edit-request'));
    check('admin sees Delete on any request (rule 4)', await buttonExists(cdp, 'delete-request'));
    check('admin sees status actions', await buttonExists(cdp, 'accept-request') && await buttonExists(cdp, 'cancel-request'));

    await click(cdp, `[data-testid="accept-request"]`);
    await waitFor(cdp, `document.querySelector('[data-testid="confirm-action"]')`, 10000, 'accept confirm modal (admin)');
    await click(cdp, `[data-testid="confirm-action"]`);
    await waitFor(cdp, `document.querySelector('[data-testid="status-badge"]').dataset.status === 'inprogress'`, 20000, 'admin accept');
    check('admin accept → inprogress', true);
    check('admin recorded as the assigned donor', await bodyIncludes(cdp, 'E2E Admin'));

    // 14. Logout ─────────────────────────────────────────────────────────────
    console.log('\n── Logout ──');
    await goto(cdp, '/dashboard/profile');
    await waitFor(cdp, `document.querySelector('[data-testid="logout-button"]')`, 15000, 'logout button');
    await click(cdp, `[data-testid="logout-button"]`);
    await waitFor(cdp, `location.pathname === '/login'`, 15000, 'logout → login');
    check('logout → /login', true);
    check('session cleared', (await cdp.eval(`localStorage.getItem('blood_donation_token')`)) === null);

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
  console.log('All donation request E2E tests passed.');
  process.exit(0);
}

main().catch((err) => {
  console.error('\nE2E run failed:', err.message);
  process.exit(1);
});
