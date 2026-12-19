/**
 * Donation acceptance workflow E2E — drives a real headless Edge through
 * the Chrome DevTools Protocol using only Node's built-in fetch + WebSocket.
 *
 * Prerequisites (both servers running):
 *   server:  cd server && npm start                      (API on :5000)
 *   client:  cd client && npm run build && npm start -- -p 3001
 *
 * Run:  cd client && APP_URL=http://localhost:3001 node tests/e2e-workflow.mjs
 *
 * What it verifies (the acceptance workflow requirements):
 *   1.  the detail page renders ALL request information
 *   2.  the Donate button opens a confirmation modal
 *   3.  the modal shows the signed-in donor's name + email as READ-ONLY fields
 *   4.  confirming assigns the authenticated donor (pending → inprogress)
 *   5.  the assigned donor's identity (name + email) renders ONLY while
 *       the request is inprogress
 *   6.  Done/Cancel are shown ONLY to the assigned donor while inprogress —
 *       never to a volunteer, an admin, or another donor
 *   7.  after Done the buttons disappear again
 *   8.  an already-assigned request cannot be accepted a second time (API)
 *   9.  the admin keeps manage rights (Edit/Delete) on any request
 *  10.  the volunteer gets no field actions on the detail page
 *
 * The full server-side matrix (concurrent races, 401/403, every status
 * transition) lives in server/tests/workflow.integration.mjs.
 */
import { spawn } from 'node:child_process';
import { mkdtemp, readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const APP = process.env.APP_URL || 'http://localhost:3001';
const API = 'http://localhost:5000';
const DEBUG_PORT = 9337;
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
    const proto = el instanceof window.HTMLTextAreaElement
      ? window.HTMLTextAreaElement.prototype
      : window.HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(proto, 'value').set;
    setter.call(el, ${JSON.stringify(value)});
    el.dispatchEvent(new Event('input', { bubbles: true }));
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

async function exists(cdp, selector) {
  return cdp.eval(`Boolean(document.querySelector(${q(selector)}))`);
}

async function buttonExists(cdp, testid) {
  return cdp.eval(`Boolean(document.querySelector('[data-testid=${JSON.stringify(testid)}]'))`);
}

async function bodyIncludes(cdp, text) {
  return cdp.eval(`document.body.textContent.includes(${JSON.stringify(text)})`);
}

async function textOf(cdp, selector) {
  return cdp.eval(`(document.querySelector(${q(selector)})?.textContent ?? '').trim()`);
}

async function badgeStatus(cdp) {
  return cdp.eval(`document.querySelector('[data-testid="status-badge"]')?.dataset.status ?? null`);
}

// ── Edge launcher ────────────────────────────────────────────────────────────
async function launchEdge() {
  const userDataDir = await mkdtemp(path.join(os.tmpdir(), 'blood-e2e-wf-'));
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
  return { id: login.json.data.user.id, name, email, token: login.json.data.token };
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

function requestPayload(overrides = {}) {
  return {
    requesterName: 'Workflow Requester',
    recipientName: 'Workflow Recipient',
    recipientDistrict: 'Dhaka',
    recipientUpazila: 'Mirpur',
    hospitalName: 'Workflow Hospital',
    fullAddress: 'House 7, Workflow Avenue, Mirpur, Dhaka',
    bloodGroup: 'O+',
    donationDate: '2027-04-20',
    donationTime: '11:30',
    requestMessage: 'Seeded by the workflow E2E suite',
    ...overrides,
  };
}

async function createRequest(token, overrides = {}) {
  const res = await apiCall('/api/v1/donations/requests', {
    method: 'POST',
    token,
    body: requestPayload(overrides),
  });
  if (res.status !== 201) throw new Error(`seed failed: ${res.status} ${JSON.stringify(res.json)}`);
  return res.json.data.request.id;
}

// ── UI session helpers ───────────────────────────────────────────────────────
async function loginVia(cdp, email, nextPath) {
  await goto(cdp, `/login?next=${encodeURIComponent(nextPath)}`);
  await waitForHydration(cdp, '#login-email', 15000, 'login form');
  await typeInto(cdp, '#login-email', email);
  await typeInto(cdp, '#login-password', 'password123');
  await click(cdp, `button[type="submit"]`);
  await waitFor(cdp, `location.pathname === ${JSON.stringify(nextPath)}`, 25000, `login ${email}`);
}

async function openDetail(cdp, id) {
  await goto(cdp, `/donation-requests/${id}`);
  await waitFor(cdp, `document.querySelector('[data-testid="request-actions"]')`, 20000, 'detail actions');
}

/** Confirm whatever confirmation modal is open. */
async function confirmModal(cdp, label = 'confirm modal') {
  await waitFor(cdp, `document.querySelector('[data-testid="confirm-action"]')`, 10000, label);
  await click(cdp, `[data-testid="confirm-action"]`);
}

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
  const EMAIL_R = `wf-req-${stamp}@test.dev`;
  const EMAIL_B = `wf-b-${stamp}@test.dev`;
  const EMAIL_C = `wf-c-${stamp}@test.dev`;
  const EMAIL_V = `wf-v-${stamp}@test.dev`;
  const EMAIL_D = `wf-d-${stamp}@test.dev`;
  const NAME_B = `WF Donor ${stamp}`;

  const requester = await registerViaApi(EMAIL_R, 'Workflow Requester');
  const donorB = await registerViaApi(EMAIL_B, NAME_B);
  const donorC = await registerViaApi(EMAIL_C, `WF Stranger ${stamp}`);
  const volunteer = await registerViaApi(EMAIL_V, `WF Volunteer ${stamp}`);
  const admin = await registerViaApi(EMAIL_D, `WF Admin ${stamp}`);
  await promoteTo(volunteer.id, 'volunteer');
  await promoteTo(admin.id, 'admin');

  const r1 = await createRequest(requester.token); // the workflow request
  const r2 = await createRequest(requester.token); // API double-accept target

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

  try {
    // 1. Detail page shows all request information (req 1) ───────────────────
    console.log('\n── Detail page information (req 1) ──');
    await loginVia(cdp, EMAIL_B, `/donation-requests/${r1}`);
    await openDetail(cdp, r1);
    check('recipient name shown', await bodyIncludes(cdp, 'Workflow Recipient'));
    check('hospital shown', await bodyIncludes(cdp, 'Workflow Hospital'));
    check('full address shown', await bodyIncludes(cdp, 'Workflow Avenue'));
    check('donation date shown', await bodyIncludes(cdp, '2027-04-20'));
    check('donation time shown', await bodyIncludes(cdp, '11:30'));
    check('requester name + email shown',
      (await bodyIncludes(cdp, 'Workflow Requester')) && (await bodyIncludes(cdp, EMAIL_R)));
    check('request message shown', await bodyIncludes(cdp, 'Seeded by the workflow E2E suite'));
    check('blood group badge shown', await bodyIncludes(cdp, 'O+'));
    check('status badge is pending', (await badgeStatus(cdp)) === 'pending');

    // 2/3. Donate button → modal with read-only donor identity (req 2, 3) ───
    console.log('\n── Donate button + confirmation modal (req 2, 3) ──');
    await waitForHydration(cdp, '[data-testid="accept-request"]', 15000, 'Donate button');
    check('Donate button present', await buttonExists(cdp, 'accept-request'));
    check("button label is exactly 'Donate'",
      (await textOf(cdp, '[data-testid="accept-request"]')) === 'Donate',
      await textOf(cdp, '[data-testid="accept-request"]'));

    await click(cdp, '[data-testid="accept-request"]');
    await waitFor(cdp, `document.querySelector('[data-testid="donor-identity"]')`, 10000, 'donor identity block');
    check('confirmation modal opens', await exists(cdp, '[data-testid="confirm-action"]'));
    check('modal shows the Donating-as block', await exists(cdp, '[data-testid="donor-identity"]'));

    const identity = await cdp.eval(`(() => {
      const name = document.querySelector('[data-testid="donor-identity-name"]');
      const email = document.querySelector('[data-testid="donor-identity-email"]');
      if (!name || !email) return null;
      return {
        nameReadOnly: name.readOnly,
        emailReadOnly: email.readOnly,
        nameValue: name.value,
        emailValue: email.value,
      };
    })()`);
    check('donor name field is read-only', identity?.nameReadOnly === true, JSON.stringify(identity));
    check('donor name matches the signed-in user', identity?.nameValue === NAME_B, `got ${identity?.nameValue}`);
    check('donor email field is read-only', identity?.emailReadOnly === true);
    check('donor email matches the signed-in user', identity?.emailValue === EMAIL_B, `got ${identity?.emailValue}`);
    check('confirm button labelled Donate',
      (await textOf(cdp, '[data-testid="confirm-action"]')) === 'Donate');

    // 4/5. Confirm → assigned, inprogress, identity shown (req 4, 5) ────────
    console.log('\n── Confirm assigns the donor (req 4, 5) ──');
    await click(cdp, '[data-testid="confirm-action"]');
    await waitFor(cdp, `document.querySelector('[data-testid="status-badge"]')?.dataset.status === 'inprogress'`, 20000, 'inprogress badge');
    check('confirm → status inprogress', (await badgeStatus(cdp)) === 'inprogress');
    check('success flash shown', await bodyIncludes(cdp, 'Request accepted'));
    check('assigned-donor block rendered', await exists(cdp, '[data-testid="assigned-donor"]'));
    check('assigned donor shows the name', await bodyIncludes(cdp, NAME_B));
    check('assigned donor shows the email', await bodyIncludes(cdp, EMAIL_B));
    check('Donate button gone once assigned', !(await buttonExists(cdp, 'accept-request')));

    // 6. Done/Cancel only for the assigned donor (req 6) ─────────────────────
    console.log('\n── Done/Cancel visibility (req 6) ──');
    check('assigned donor sees Done', await buttonExists(cdp, 'mark-done'));
    check('assigned donor sees Cancel', await buttonExists(cdp, 'cancel-request'));

    await loginVia(cdp, EMAIL_V, `/donation-requests/${r1}`);
    await openDetail(cdp, r1);
    check('volunteer sees NO Done on someone else\'s inprogress', !(await buttonExists(cdp, 'mark-done')));
    check('volunteer sees NO Cancel on someone else\'s inprogress', !(await buttonExists(cdp, 'cancel-request')));
    check('volunteer sees no Edit (req 10)', !(await buttonExists(cdp, 'edit-request')));
    check('volunteer sees no Delete (req 10)', !(await buttonExists(cdp, 'delete-request')));
    check('volunteer still sees the assigned donor block', await exists(cdp, '[data-testid="assigned-donor"]'));

    await loginVia(cdp, EMAIL_D, `/donation-requests/${r1}`);
    await openDetail(cdp, r1);
    check('admin keeps Edit on any request (req 9)', await buttonExists(cdp, 'edit-request'));
    check('admin keeps Delete on any request (req 9)', await buttonExists(cdp, 'delete-request'));
    check('admin sees NO Done while not the assignee (req 6)', !(await buttonExists(cdp, 'mark-done')));
    check('admin sees NO Cancel while not the assignee (req 6)', !(await buttonExists(cdp, 'cancel-request')));

    await loginVia(cdp, EMAIL_C, `/donation-requests/${r1}`);
    await openDetail(cdp, r1);
    check('another donor sees no Done/Cancel on an assigned request',
      !(await buttonExists(cdp, 'mark-done')) && !(await buttonExists(cdp, 'cancel-request')));
    check('another donor sees no Donate while assigned',
      !(await buttonExists(cdp, 'accept-request')));

    // 7. Done hides the buttons again (req 7) + identity hidden (req 5) ─────
    console.log('\n── Mark done (req 5, 7) ──');
    await loginVia(cdp, EMAIL_B, `/donation-requests/${r1}`);
    await openDetail(cdp, r1);
    check('assigned donor gets Done back on re-visit', await buttonExists(cdp, 'mark-done'));
    await click(cdp, '[data-testid="mark-done"]');
    await confirmModal(cdp, 'done confirm modal');
    await waitFor(cdp, `document.querySelector('[data-testid="status-badge"]')?.dataset.status === 'done'`, 20000, 'done badge');
    check('done → status badge done', (await badgeStatus(cdp)) === 'done');
    check('done flash shown', await bodyIncludes(cdp, 'Donation marked as done'));
    check('Done button hidden after done (req 7)', !(await buttonExists(cdp, 'mark-done')));
    check('Cancel button hidden after done (req 7)', !(await buttonExists(cdp, 'cancel-request')));
    check('assigned-donor block hidden once not inprogress (req 5)',
      !(await exists(cdp, '[data-testid="assigned-donor"]')));

    await loginVia(cdp, EMAIL_C, `/donation-requests/${r1}`);
    await openDetail(cdp, r1);
    check('stranger sees no actions on a done request',
      !(await buttonExists(cdp, 'accept-request')) &&
      !(await buttonExists(cdp, 'mark-done')) &&
      !(await buttonExists(cdp, 'cancel-request')) &&
      !(await buttonExists(cdp, 'edit-request')) &&
      !(await buttonExists(cdp, 'delete-request')));

    // 8. Already-assigned request cannot be accepted again (req 8) ──────────
    console.log('\n── Double acceptance blocked (req 8) ──');
    const first = await apiCall(`/api/v1/donations/requests/${r2}/accept`, {
      method: 'POST',
      token: donorB.token,
    });
    check('first accept → 200 inprogress',
      first.status === 200 && first.json?.data?.request?.donationStatus === 'inprogress',
      `got ${first.status}`);
    const second = await apiCall(`/api/v1/donations/requests/${r2}/accept`, {
      method: 'POST',
      token: donorC.token,
    });
    check('second accept → 409 (already assigned)', second.status === 409, `got ${second.status}`);
    const readback = await apiCall(`/api/v1/donations/requests/${r2}`, { token: donorC.token });
    check('assignee stays the first donor',
      readback.json?.data?.request?.acceptedBy === donorB.id,
      `got ${readback.json?.data?.request?.acceptedBy}`);
    check('status stays inprogress after the rejected accept',
      readback.json?.data?.request?.donationStatus === 'inprogress');
    const unauth = await apiCall(`/api/v1/donations/requests/${r2}/accept`, { method: 'POST' });
    check('accept without a token → 401', unauth.status === 401, `got ${unauth.status}`);
  } finally {
    try {
      proc.kill();
    } catch {
      /* already gone */
    }
  }

  // ── Summary ────────────────────────────────────────────────────────────────
  const failed = results.filter((r) => !r.ok);
  console.log('\n============================================================');
  console.log(`TOTAL: ${results.length}  PASS: ${results.length - failed.length}  FAIL: ${failed.length}`);
  if (failed.length) {
    console.log('Failed:');
    for (const f of failed) console.log(`  ✗ ${f.name}${f.detail ? ` — ${f.detail}` : ''}`);
  }
  process.exit(failed.length ? 1 : 0);
}

main().catch((err) => {
  console.error('E2E run aborted:', err);
  process.exit(1);
});
